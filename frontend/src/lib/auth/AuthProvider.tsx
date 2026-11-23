'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AUTH_URL,
  apiFetch,
  onSessionExpired,
  refreshSession,
  setAccessToken,
  type AuthResponse,
  type AuthUser,
} from '../api/client';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'TENANT' | 'LANDLORD';
}

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** Re-reads the session from the refresh cookie (used after the Google redirect). */
  restoreSession: () => Promise<AuthUser | null>;
  /** Full-page redirect to the backend, which redirects to Google. */
  loginWithGoogle: () => void;
  /** Replaces the cached user after a profile update. */
  updateUser: (user: AuthUser) => void;
  /** Clears the in-memory session without calling the API (after a password change the server already revoked it). */
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const applySession = useCallback((session: AuthResponse | null): AuthUser | null => {
    setAccessToken(session?.accessToken ?? null);
    setUser(session?.user ?? null);
    setStatus(session !== null ? 'authenticated' : 'guest');
    return session?.user ?? null;
  }, []);

  const restoreSession = useCallback(async () => applySession(await refreshSession()), [applySession]);

  // Restore the session once on load (refreshSession is single-flight, so StrictMode's double effect is safe).
  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    onSessionExpired(() => applySession(null));
    return () => onSessionExpired(null);
  }, [applySession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', json: { email, password } });
      return applySession(session) as AuthUser;
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const session = await apiFetch<AuthResponse>('/api/auth/register', { method: 'POST', json: input });
      return applySession(session) as AuthUser;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>('/api/auth/logout', { method: 'POST' });
    } finally {
      applySession(null);
    }
  }, [applySession]);

  const loginWithGoogle = useCallback(() => {
    window.location.href = `${AUTH_URL}/api/auth/google`;
  }, []);

  const updateUser = useCallback((next: AuthUser) => setUser(next), []);
  const clearSession = useCallback(() => {
    applySession(null);
  }, [applySession]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, register, logout, restoreSession, loginWithGoogle, updateUser, clearSession }),
    [user, status, login, register, logout, restoreSession, loginWithGoogle, updateUser, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
