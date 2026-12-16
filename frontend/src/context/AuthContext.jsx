import { useEffect, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api, { TOKEN_KEY } from '../api/client';
import { enterDemoMode, exitDemoMode, getDemoModeUser } from '../api/demoPreview';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [user, setUser] = useState(() => getDemoModeUser());
  const [isDemoPreview, setIsDemoPreview] = useState(() => Boolean(getDemoModeUser()));
  const [loading, setLoading] = useState(() => !getDemoModeUser() && Boolean(sessionStorage.getItem(TOKEN_KEY)));

  const refreshUser = useCallback(async () => {
    const demo = getDemoModeUser();
    if (demo) {
      setUser(demo);
      setLoading(false);
      return;
    }
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
    } catch {
      sessionStorage.removeItem(TOKEN_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const demo = getDemoModeUser();
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!demo && token) {
      api
        .get('/auth/me')
        .then((res) => {
          if (active) setUser(res.data.user);
        })
        .catch(() => {
          sessionStorage.removeItem(TOKEN_KEY);
          if (active) setUser(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    const handleExpired = () => {
      if (active) {
        qc.clear();
        setUser(null);
      }
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => {
      active = false;
      window.removeEventListener('auth:expired', handleExpired);
    };
  }, [qc]);

  const login = async (username, password) => {
    exitDemoMode();
    setIsDemoPreview(false);
    qc.clear();
    const res = await api.post('/auth/login', { username, password });
    sessionStorage.setItem(TOKEN_KEY, res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const enterPreview = (username) => {
    sessionStorage.removeItem(TOKEN_KEY);
    qc.clear();
    const demoUser = enterDemoMode(username);
    setIsDemoPreview(true);
    setUser(demoUser);
    return demoUser;
  };

  const logout = async () => {
    if (!isDemoPreview) {
      try {
        await api.post('/auth/logout');
      } catch {
        // ignore logout error
      }
    }
    exitDemoMode();
    sessionStorage.removeItem(TOKEN_KEY);
    qc.clear();
    setIsDemoPreview(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoPreview,
        login,
        enterPreview,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
