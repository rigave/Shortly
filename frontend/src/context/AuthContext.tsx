import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { AppConfig, User } from '../types';

const FALLBACK_CONFIG: AppConfig = {
  shortBaseUrl: 'http://localhost:4000',
  shortHost: 'localhost:4000',
  googleAuthEnabled: false,
  paymentsMock: false,
  razorpayConfigured: false,
  price: { amount: 9900, display: '₹99', currency: 'INR', interval: 'month' },
  trialDays: 14,
  trialLinkLimit: 25,
};

interface AuthContextValue {
  user: User | null;
  config: AppConfig;
  loading: boolean;
  refresh: () => Promise<User | null>;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AppConfig>(FALLBACK_CONFIG);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<{ user: User | null }>('/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [configResult, meResult] = await Promise.allSettled([
        api.get<AppConfig>('/config'),
        api.get<{ user: User | null }>('/auth/me'),
      ]);
      if (!active) return;
      if (configResult.status === 'fulfilled' && configResult.value) setConfig(configResult.value);
      if (meResult.status === 'fulfilled' && meResult.value) setUser(meResult.value.user);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ user: User }>('/auth/login', { email, password });
    setUser(data.user);
    return data.user;
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const data = await api.post<{ user: User }>('/auth/signup', { name, email, password });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, config, loading, refresh, login, signup, logout }),
    [user, config, loading, refresh, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
