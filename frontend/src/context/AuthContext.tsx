import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, Store } from '../types';
import {
  api,
  getAuthToken,
  getRefreshToken,
  setAuthToken,
  setRefreshToken,
  removeAuthToken,
  removeRefreshToken,
} from '../services/api';

interface AuthContextType {
  user: User | null;
  store: Store | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  registerStore: (data: any) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearLocalSession = useCallback(() => {
    removeAuthToken();
    removeRefreshToken();
    setUser(null);
    setStore(null);
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    const token = getAuthToken();
    const refreshToken = getRefreshToken();
    if (!token && !refreshToken) {
      setIsLoading(false);
      return;
    }

    try {
      const data = await api.getMe();
      setUser(data);
      if (data.store) {
        setStore(data.store);
      }
    } catch (err) {
      console.error('Failed to load user session:', err);
      clearLocalSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearLocalSession]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  // Automatically log out if refresh token expires/revoked mid-session
  useEffect(() => {
    const handleExpired = () => {
      clearLocalSession();
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [clearLocalSession]);

  const login = async (credentials: { email: string; password: string }) => {
    setIsLoading(true);
    try {
      const { token, refreshToken, user: userData } = await api.login(credentials);
      setAuthToken(token);
      if (refreshToken) setRefreshToken(refreshToken);
      setUser(userData);
      if (userData.store) {
        setStore(userData.store);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const registerStore = async (data: any) => {
    setIsLoading(true);
    try {
      const { token, refreshToken, user: userData, store: storeData } =
        await api.registerStore(data);
      setAuthToken(token);
      if (refreshToken) setRefreshToken(refreshToken);
      setUser(userData);
      setStore(storeData);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    const rt = getRefreshToken();
    const hasAccess = !!getAuthToken();
    if (hasAccess || rt) {
      api.logout(rt).catch(() => {});
    }
    clearLocalSession();
  };

  const refreshUser = async () => {
    await fetchCurrentUser();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        store,
        isAuthenticated: !!user,
        isLoading,
        login,
        registerStore,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within a CartProvider');
  }
  return context;
};
