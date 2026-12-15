import axios, { AxiosError } from 'axios';
import type { ApiError } from '../types';

export const TOKEN_KEY = 'caretrail_token';
export const USER_KEY = 'caretrail_user';

const client = axios.create({
  // Dev server: the API runs separately (set VITE_API_BASE_URL, default port 8080).
  // Production build: the site is served by the API itself, so requests go to the same address.
  baseURL: import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:8080'),
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Attach the JWT to every request.
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Expired / invalid session: clear it and bounce to /login.
client.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiError>) => {
    const isAuthCall = error.config?.url?.includes('/api/auth/');
    if (error.response?.status === 401 && !isAuthCall && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  },
);

/** Human-readable message from any API / network error. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiError>(error)) {
    if (!error.response) {
      return 'Cannot reach the CareTrail API. Is the backend running on port 8080?';
    }
    const data = error.response.data;
    if (data?.fieldErrors && Object.keys(data.fieldErrors).length > 0) {
      const [field, message] = Object.entries(data.fieldErrors)[0];
      return `${field}: ${message}`;
    }
    if (data?.message) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default client;
