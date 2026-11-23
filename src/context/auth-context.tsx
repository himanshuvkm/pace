import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { User, AuthResponse, OnboardingParams } from '../types/auth';
import { apiRequest, setApiAuthToken } from '../api/client';
import { saveAuthToken, getAuthToken, removeAuthToken } from '../utils/storage';
import { registerForPushNotificationsAsync } from '../utils/notifications';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  completeOnboarding: (params: OnboardingParams) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Rehydrate session on initial mount
  useEffect(() => {
    let active = true;
    async function loadStoredAuth() {
      try {
        const storedToken = await getAuthToken();
        if (storedToken) {
          setApiAuthToken(storedToken);
          const data = await apiRequest<{ user: User }>('/api/auth/me');
          if (active) {
            setToken(storedToken);
            setUser(data.user);
            void registerForPushNotificationsAsync();
          }
        }
      } catch (error) {
        setApiAuthToken(null);
        if (isInvalidSession(error)) await removeAuthToken().catch(() => undefined);
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadStoredAuth();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSuccess = useCallback(async (authRes: AuthResponse) => {
    await saveAuthToken(authRes.token);
    setApiAuthToken(authRes.token);
    setToken(authRes.token);
    setUser(authRes.user);
    void registerForPushNotificationsAsync();
  }, []);

  const login = useCallback(async (email: string, pass: string) => {
    const res = await apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: pass })
    });
    await handleAuthSuccess(res);
  }, [handleAuthSuccess]);

  const register = useCallback(async (name: string, email: string, pass: string) => {
    const res = await apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password: pass })
    });
    await handleAuthSuccess(res);
  }, [handleAuthSuccess]);

  const loginWithGoogle = useCallback(async (idToken: string) => {
    const res = await apiRequest<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    });
    await handleAuthSuccess(res);
  }, [handleAuthSuccess]);

  const completeOnboarding = useCallback(async (params: OnboardingParams) => {
    const res = await apiRequest<{ user: User }>('/api/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify(params)
    });
    setUser(res.user);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User }>('/api/auth/me');
      setUser(data.user);
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(async () => {
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    await removeAuthToken();
  }, []);

  const value = useMemo(() => ({
    user,
    token,
    isLoading,
    login,
    register,
    loginWithGoogle,
    completeOnboarding,
    refreshUser,
    logout
  }), [user, token, isLoading, login, register, loginWithGoogle, completeOnboarding, refreshUser, logout]);

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

function isInvalidSession(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error &&
    (error.status === 401 || error.status === 404);
}
