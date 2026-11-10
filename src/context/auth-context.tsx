import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, AuthResponse, OnboardingParams } from '../types/auth';
import { apiRequest, setApiAuthToken } from '../api/client';
import { saveAuthToken, getAuthToken, removeAuthToken } from '../utils/storage';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  completeOnboarding: (params: OnboardingParams) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Rehydrate session on initial mount
  useEffect(() => {
    async function loadStoredAuth() {
      try {
        const storedToken = await getAuthToken();
        if (storedToken) {
          setApiAuthToken(storedToken);
          setToken(storedToken);
          const data = await apiRequest<{ user: User }>('/api/auth/me');
          setUser(data.user);
        }
      } catch (err) {
        // Stale or invalid token
        await removeAuthToken();
        setApiAuthToken(null);
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }
    loadStoredAuth();
  }, []);

  async function handleAuthSuccess(authRes: AuthResponse) {
    setApiAuthToken(authRes.token);
    await saveAuthToken(authRes.token);
    setToken(authRes.token);
    setUser(authRes.user);
  }

  async function login(email: string, pass: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: pass })
    });
    await handleAuthSuccess(res);
  }

  async function register(name: string, email: string, pass: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password: pass })
    });
    await handleAuthSuccess(res);
  }

  async function loginWithGoogle(idToken: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    });
    await handleAuthSuccess(res);
  }

  async function completeOnboarding(params: OnboardingParams) {
    const res = await apiRequest<{ user: User }>('/api/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify(params)
    });
    setUser(res.user);
  }

  async function logout() {
    await removeAuthToken();
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        loginWithGoogle,
        completeOnboarding,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
