import axios from 'axios';

/**
 * Axios instance with base URL from env.
 * Auth token injected by AuthContext on login.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL + "/api" || 'http://localhost:5000/api',
});

// ── Request interceptor: inject token from localStorage on every call ─────────
api.interceptors.request.use(
  (config) => {
    const stored = localStorage.getItem('mockmate_user');
    if (stored) {
      try {
        const { token } = JSON.parse(stored);
        if (token) config.headers.Authorization = `Bearer ${token}`;
      } catch { /* ignore parse error */ }
    }
    // Log outgoing request in dev
    console.log(`[API] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor: auto-logout on stale token, log all errors ─────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.response?.data?.error || error.message;
    console.error(`[API Error] ${status || 'Network'}: ${message}`);

    // If token is invalid or user no longer exists → clear session and redirect
    if (status === 401) {
      localStorage.removeItem('mockmate_user');
      delete api.defaults.headers.common['Authorization'];
      window.location.href = '/login';
    }

    return Promise.reject(error);
  }
);

export default api;
