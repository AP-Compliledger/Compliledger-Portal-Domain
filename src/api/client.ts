import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from 'axios';

// API Base URL - defaults to production Railway deployment
export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'https://rmf-backend-production.up.railway.app';

// Create axios instance with default config
export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Request interceptor for auth headers (future: JWT)
apiClient.interceptors.request.use(
  (config) => {
    // Future: Add JWT token from auth store
    // const token = getAuthToken();
    // if (token) {
    //   config.headers.Authorization = `Bearer ${token}`;
    // }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Future: Handle unauthorized - redirect to login
      console.warn('[API] Unauthorized request - 401');
    }
    if (error.response?.status === 403) {
      console.warn('[API] Forbidden request - 403');
    }
    return Promise.reject(error);
  }
);

// Helper to create FormData client for file uploads
export const formDataClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'multipart/form-data',
  },
  timeout: 120000, // 2 minutes for file uploads
});

// Error parsing utility
export interface ApiErrorDetail {
  loc: string[];
  msg: string;
  type: string;
}

export interface ApiErrorResponse {
  detail: string | ApiErrorDetail[];
}

export function parseApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as ApiErrorResponse | undefined;
    if (data?.detail) {
      if (typeof data.detail === 'string') {
        return data.detail;
      }
      if (Array.isArray(data.detail)) {
        return data.detail.map((d) => d.msg).join(', ');
      }
    }
    return error.message || 'Request failed';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred';
}

// Health check (root path returns status)
export async function checkHealth(): Promise<{ status: string; service?: string; version?: string }> {
  const response = await apiClient.get('/');
  return response.data;
}

// Generic request helper with type safety
export async function apiRequest<T>(
  config: AxiosRequestConfig
): Promise<T> {
  const response = await apiClient.request<T>(config);
  return response.data;
}
