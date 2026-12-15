import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import * as api from '../api/endpoints';
import { getErrorMessage, TOKEN_KEY, USER_KEY } from '../api/client';
import type { RegisterRequest, UserSummary } from '../types';

/**
 * Sign-in state. There is deliberately no way to switch roles without a password:
 * to act as another role, sign out and sign in with that account's own email and password.
 */
interface AuthContextValue {
  user: UserSummary | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (request: RegisterRequest) => Promise<boolean>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): UserSummary | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw || !localStorage.getItem(TOKEN_KEY)) {
    return null;
  }
  try {
    return JSON.parse(raw) as UserSummary;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<UserSummary | null>(readStoredUser);
  const [initializing, setInitializing] = useState<boolean>(() => readStoredUser() !== null);

  // Re-validate a stored session on first load.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setInitializing(false);
      return;
    }
    api
      .me()
      .then((fresh) => {
        setUser(fresh);
        localStorage.setItem(USER_KEY, JSON.stringify(fresh));
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setUser(null);
      })
      .finally(() => setInitializing(false));
  }, []);

  const persist = useCallback((token: string, nextUser: UserSummary) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await api.login({ email, password });
        if (!res.token) throw new Error('Login failed');
        persist(res.token, res.user);
        if (res.user.mustChangePassword) {
          toast('You logged in with a temporary password. Please choose a new one.', { duration: 6000 });
          navigate('/change-password');
        } else {
          toast.success(`Welcome, ${res.user.fullName}`);
          navigate('/dashboard');
        }
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err, 'Login failed'));
        return false;
      }
    },
    [navigate, persist],
  );

  const register = useCallback(
    async (request: RegisterRequest) => {
      try {
        const res = await api.register(request);
        if (!res.token) {
          // Staff accounts wait for the hospital admin's approval and cannot log in yet.
          toast.success('Account created. You can log in once the hospital admin approves it.', { duration: 7000 });
          return true;
        }
        persist(res.token, res.user);
        toast.success('Account created. Welcome to CareTrail!');
        navigate('/dashboard');
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err, 'Registration failed'));
        return false;
      }
    },
    [navigate, persist],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    toast.success('Signed out');
    navigate('/login');
  }, [navigate]);

  /** Re-reads the logged-in user from the server (e.g. after changing the password). */
  const refreshUser = useCallback(async () => {
    const fresh = await api.me();
    localStorage.setItem(USER_KEY, JSON.stringify(fresh));
    setUser(fresh);
  }, []);

  const value = useMemo(
    () => ({ user, initializing, login, register, logout, refreshUser }),
    [user, initializing, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
