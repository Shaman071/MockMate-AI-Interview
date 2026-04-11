import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../utils/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore auth state from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('mockmate_user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setUser(parsed);
        if (parsed.token) {
          api.defaults.headers.common['Authorization'] = `Bearer ${parsed.token}`;
        }
      } catch {
        localStorage.removeItem('mockmate_user');
      }
    }
    setLoading(false);
  }, []);

  const login = (userData) => {
    localStorage.setItem('mockmate_user', JSON.stringify(userData));
    api.defaults.headers.common['Authorization'] = `Bearer ${userData.token}`;
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('mockmate_user');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
  };

  /**
   * Merge partial updates into the current user.
   * ✅ ALWAYS preserves the token — endpoints like /upload and /auth/me
   *    don't return a token, so without this the token gets wiped and
   *    the next API call has no Authorization header.
   */
  const updateUser = (updates) => {
    setUser((prev) => {
      const merged = {
        ...prev,
        ...updates,
        // Never let a token-less response overwrite a valid existing token
        token: updates.token || prev?.token,
      };
      localStorage.setItem('mockmate_user', JSON.stringify(merged));
      return merged;
    });
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};