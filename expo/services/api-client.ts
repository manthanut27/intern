import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import type { ApiErrorResponse } from '@/types/api';

const DEFAULT_API_URL = 'http://10.0.2.2:5000/api';
const REQUEST_TIMEOUT_MS = 15_000;
const SESSION_COOKIE_KEY = 'health_preauth_session_cookie';

const REDACTED_KEYS = new Set([
  'password',
  'pass',
  'token',
  'sessiontoken',
  'cookie',
  'set-cookie',
  'authorization',
  'secret',
  'x-session-token',
]);

let activityCallback: (() => void) | null = null;
let unauthorizedCallback: (() => void) | null = null;

export function registerActivityCallback(cb: (() => void) | null): void {
  activityCallback = cb;
}

export function registerUnauthorizedCallback(cb: (() => void) | null): void {
  unauthorizedCallback = cb;
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const baseUrl = configured && configured.length > 0 ? configured : DEFAULT_API_URL;
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl)) {
    const devHost = hostUri.split(':')[0]?.trim();
    if (devHost && devHost !== 'localhost' && devHost !== '127.0.0.1') {
      return baseUrl.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)/i, `$1${devHost}`);
    }
  }
  return baseUrl;
}

/**
 * Normalizes all HTTP, API envelope, and network errors into a predictable class.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;
  readonly isNetworkError: boolean;
  readonly isAuthError: boolean;
  readonly isLocked: boolean;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.isNetworkError = Boolean(params.isNetworkError);
    this.isAuthError = params.status === 401;
    this.isLocked = params.status === 423 || params.code === 'ACCOUNT_LOCKED';
  }
}

export async function getStoredSessionCookie(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(SESSION_COOKIE_KEY);
  } catch {
    return null;
  }
}

export async function setStoredSessionCookie(value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(SESSION_COOKIE_KEY, value);
  } catch {
    // SecureStore may be unavailable on web or restricted environments
  }
}

export async function clearStoredSessionCookie(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(SESSION_COOKIE_KEY);
  } catch {
    // Ignore cleanup errors
  }
}

function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitive(val, depth + 1);
      }
    }
    return output;
  }
  return value;
}

function devLog(label: string, payload: unknown): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log(`[API] ${label}`, redactSensitive(payload));
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<ApiErrorResponse>;
    const status = axiosErr.response?.status ?? 0;
    const envelope = axiosErr.response?.data;

    if (!axiosErr.response) {
      const isTimeout = axiosErr.code === 'ECONNABORTED';
      return new ApiError({
        status: 0,
        code: isTimeout ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        message: isTimeout
          ? 'Request timed out. Please check your connection and try again.'
          : 'Unable to reach server. Working offline or backend unavailable.',
        isNetworkError: true,
      });
    }

    const rawError = (envelope as unknown as { error?: unknown })?.error;
    const serverCode =
      typeof rawError === 'object' && rawError !== null
        ? (rawError as { code?: string }).code
        : undefined;
    const serverMessage =
      typeof rawError === 'string'
        ? rawError
        : typeof rawError === 'object' && rawError !== null
          ? (rawError as { message?: string }).message
          : undefined;
    const serverDetails =
      typeof rawError === 'object' && rawError !== null
        ? (rawError as { details?: Record<string, unknown> }).details
        : undefined;

    if (status === 401) {
      return new ApiError({
        status: 401,
        code: serverCode ?? 'UNAUTHENTICATED',
        message: serverMessage ?? 'Your session has expired. Please sign in again.',
        details: serverDetails,
      });
    }

    if (status === 403) {
      return new ApiError({
        status: 403,
        code: serverCode ?? 'FORBIDDEN',
        message: serverMessage ?? 'You do not have permission to perform this action.',
        details: serverDetails,
      });
    }

    if (status === 404) {
      return new ApiError({
        status: 404,
        code: serverCode ?? 'NOT_FOUND',
        message: serverMessage ?? 'Requested record was not found or is outside your scope.',
        details: serverDetails,
      });
    }

    if (status === 423) {
      return new ApiError({
        status: 423,
        code: serverCode ?? 'ACCOUNT_LOCKED',
        message:
          serverMessage ??
          'Account locked due to 5 consecutive failed sign-in attempts. Try again after 15 minutes.',
        details: serverDetails,
      });
    }

    return new ApiError({
      status,
      code: serverCode ?? `HTTP_${status}`,
      message: serverMessage ?? axiosErr.message ?? 'An unexpected server error occurred.',
      details: serverDetails,
    });
  }

  if (error instanceof Error) {
    return new ApiError({
      status: 0,
      code: 'UNKNOWN_ERROR',
      message: error.message,
    });
  }

  return new ApiError({
    status: 0,
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred.',
  });
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: false,
  adapter: 'fetch',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    activityCallback?.();

    const storedCookie = await getStoredSessionCookie();
    if (storedCookie && config.headers) {
      if (storedCookie.startsWith('Bearer ')) {
        config.headers.Authorization = storedCookie;
      } else {
        const sidMatch = storedCookie.match(/(?:^|;\s*)sid=([^;]+)/);
        const token = sidMatch ? sidMatch[1].trim() : storedCookie.trim();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    }

    devLog(`-> ${config.method?.toUpperCase()} ${config.baseURL ?? ''}${config.url ?? ''}`, {
      params: config.params,
      data: config.data,
    });

    return config;
  },
  (error) => Promise.reject(normalizeApiError(error)),
);

apiClient.interceptors.response.use(
  async (response) => {
    activityCallback?.();

    const setCookieHeader: unknown = response.headers?.['set-cookie'];
    if (Array.isArray(setCookieHeader) && setCookieHeader.length > 0 && typeof setCookieHeader[0] === 'string') {
      await setStoredSessionCookie(setCookieHeader[0]);
    } else if (typeof setCookieHeader === 'string' && setCookieHeader.length > 0) {
      await setStoredSessionCookie(setCookieHeader);
    }

    devLog(`<- ${response.status} ${response.config.url}`, {
      status: response.status,
    });

    return response;
  },
  (error) => {
    const normalized = normalizeApiError(error);
    if (axios.isAxiosError(error) && !error.response) {
      devLog(`<- ERR ${normalized.status} ${normalized.code}`, {
        message: normalized.message,
        axiosCode: error.code,
        axiosMessage: error.message,
        baseURL: error.config?.baseURL,
        url: error.config?.url,
      });
    } else {
      devLog(`<- ERR ${normalized.status} ${normalized.code}`, {
        message: normalized.message,
      });
    }
    if (normalized.isAuthError) {
      unauthorizedCallback?.();
    }
    return Promise.reject(normalized);
  },
);
