import axios from 'axios';
import { getDemoModeUser, runDemoAdapter } from './demoPreview';

export const TOKEN_KEY = 'preauth_token';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (getDemoModeUser() && !config.url?.includes('/auth/login')) {
    config.adapter = () => runDemoAdapter(config);
    return config;
  }
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      sessionStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    return Promise.reject(err);
  }
);

export function getApiError(err) {
  return err?.response?.data?.error || err?.message || 'Request failed';
}

export default api;
