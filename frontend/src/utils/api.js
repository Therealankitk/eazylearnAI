import axios from 'axios';

// Same-origin by default (Vite proxies /api in dev; Express serves the build in prod).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  withCredentials: true,
  timeout: 180000,
});

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const SILENT_401 = ['/api/auth/me', '/api/auth/login', '/api/auth/register', '/api/auth/logout'];
// Requests that can use AI credits; after them the credits shown in the app are refreshed.
const AI_REQUEST = /^\/api\/(ai\/(chat|explain|summary|generate-)|documents\/(upload|[^/]+\/(reprocess|file)))/;
const aiUsageChanged = () => window.dispatchEvent(new Event('ai-usage:changed'));

api.interceptors.response.use(
  (response) => {
    if (response.config?.method === 'post' && AI_REQUEST.test(response.config.url || '')) aiUsageChanged();
    return response;
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const status = error.response?.status;
    const data = error.response?.data;
    let message = data?.error || data?.message;
    if (!message) {
      if (error.code === 'ECONNABORTED') message = 'The request timed out. Please try again.';
      else if (!error.response) message = 'Cannot reach the server. Is the backend running?';
      else message = 'Something went wrong. Please try again.';
    }
    if (status === 429 && String(data?.details?.code || '').startsWith('AI_')) aiUsageChanged();
    if (status === 401 && !SILENT_401.some((p) => error.config?.url?.startsWith(p))) {
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: message }));
    }
    return Promise.reject(new ApiError(message, status, data?.details));
  }
);

export const unwrap = (promise) => promise.then((res) => res.data);

export const fileUrl = (path) => `${import.meta.env.VITE_API_URL || ''}${path}`;

export default api;
