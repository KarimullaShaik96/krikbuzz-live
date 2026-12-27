import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, getStoredToken, setStoredToken } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await authApi.me();
      setUser(data.user);
      return data;
    } catch {
      setUser(null);
      setStoredToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Always attempt session restore (works with HttpOnly cookie or stored token)
    const token = getStoredToken();
    if (token || document.cookie.includes('krikbuzz')) {
      refreshUser();
    } else {
      // Still ping /me once in case HttpOnly cookie is present (invisible to JS)
      refreshUser();
    }
  }, [refreshUser]);

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    if (data.token) setStoredToken(data.token);
    setUser(data.user);
    return data;
  };

  const signup = async (payload) => {
    const data = await authApi.signup(payload);
    if (data.token) setStoredToken(data.token);
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        signup,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
