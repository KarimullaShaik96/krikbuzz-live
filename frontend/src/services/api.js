import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const TOKEN_KEY = 'krikbuzz_auth_token';

export const getStoredToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage quota / privacy mode issues
  }
};

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const extractErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  return err?.response?.data?.error || err?.message || fallback;
};

export const authApi = {
  signup: (payload) => api.post('/auth/signup', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const matchApi = {
  list: () => api.get('/matches').then((r) => r.data),
  detail: (id) => api.get(`/matches/${id}`).then((r) => r.data),
  ballsSince: (id, since = 0) => api.get(`/matches/${id}/balls`, { params: { since } }).then((r) => r.data),
  leaderboard: (id) => api.get(`/matches/${id}/leaderboard`).then((r) => r.data),
  myPredictions: (id) => api.get(`/matches/${id}/predictions/me`).then((r) => r.data),
  submitPrediction: (id, payload) => api.post(`/matches/${id}/predictions`, payload).then((r) => r.data),
  chatHistory: (id, limit = 60) => api.get(`/matches/${id}/chat`, { params: { limit } }).then((r) => r.data),
  sendChat: (id, text) => api.post(`/matches/${id}/chat`, { text }).then((r) => r.data),
  askMatch: (id, question) => api.post(`/matches/${id}/ask`, { question }).then((r) => r.data),
};

export const adminApi = {
  overview: () => api.get('/admin/overview').then((r) => r.data),
  simulate: (id, payload = { action: 'tick' }) => api.post(`/matches/${id}/simulate`, payload).then((r) => r.data),
  updateStatus: (id, status) => api.patch(`/admin/matches/${id}/status`, { status }).then((r) => r.data),
};
