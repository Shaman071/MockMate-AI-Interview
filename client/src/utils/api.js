import axios from 'axios';

/**
 * Safely builds the base URL — works whether VITE_API_URL ends with /api or not.
 * Examples that all resolve correctly:
 *   https://mockmate.onrender.com        → https://mockmate.onrender.com/api
 *   https://mockmate.onrender.com/api    → https://mockmate.onrender.com/api
 *   https://mockmate.onrender.com/api/   → https://mockmate.onrender.com/api
 */
const rawBase = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const baseURL = rawBase.replace(/\/+$/, '').replace(/\/api$/, '') + '/api';

const api = axios.create({ baseURL });

// ── Request interceptor: inject token from localStorage ───────────────────────
api.interceptors.request.use(
  (config) => {
    const stored = localStorage.getItem('mockmate_user');
    if (stored) {
      try {
        const { token } = JSON.parse(stored);
        if (token) config.headers.Authorization = `Bearer ${token}`;
      } catch { /* ignore parse error */ }
    }
    console.log(`[API] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor: auto-logout on 401 ─────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.response?.data?.error || error.message;
    console.error(`[API Error] ${status || 'Network'}: ${message}`);

    if (status === 401) {
      localStorage.removeItem('mockmate_user');
      delete api.defaults.headers.common['Authorization'];
      window.location.href = '/login';
    }

    return Promise.reject(error);
  }
);

export default api;