import axios from 'axios';
import { API_BASE_URL, API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export class ApiError extends Error {
  constructor(message, status = 0, cause) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.fields = cause?.response?.data?.errors || {};
    const retryAfter = Number(cause?.response?.headers?.['retry-after']);
    this.retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
  }
}

const configuration = {
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
};

export const apiClient = axios.create(configuration);
// Token requests use a separate instance to avoid calling their own interceptor.
const csrfClient = axios.create(configuration);
let csrfToken = '';
let csrfRequest = null;
let csrfGeneration = 0;

export const resetCsrf = () => {
  csrfToken = '';
  csrfRequest = null;
  csrfGeneration += 1;
};

const normalizeError = (error) => {
  if (error instanceof ApiError) return error;

  const status = error.response?.status ?? 0;
  const serverMessage = error.response?.data?.error;
  let message = serverMessage;

  if (!message) {
    if (status === 401) message = 'Please sign in again.';
    else if (status === 403) message = 'This request was not allowed. Refresh and try again.';
    else if (status === 429) message = 'Too many attempts. Please wait a minute.';
    else if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
      message = 'The request timed out. Please try again.';
    else if (!error.response) message = 'Unable to reach the server. Check your connection.';
    else message = 'Unable to complete this request.';
  }

  return new ApiError(message, status, error);
};

const rejectRequest = (error) => {
  const normalized = normalizeError(error);
  if (normalized.status === 401) resetCsrf();
  return Promise.reject(normalized);
};

apiClient.interceptors.response.use((response) => response, rejectRequest);
csrfClient.interceptors.response.use((response) => response, rejectRequest);

const getCsrfToken = async () => {
  if (csrfToken) return csrfToken;

  if (!csrfRequest) {
    const generation = csrfGeneration;
    const pending = csrfClient
      .get(API_ENDPOINTS.SYSTEM.CSRF)
      .then((response) => {
        const token = response.data?.token;
        if (typeof token !== 'string' || token.length === 0)
          throw new ApiError('Unable to prepare a secure request. Refresh and try again.');

        // A sign-in/sign-out may have changed the account while this request ran.
        if (generation !== csrfGeneration) return getCsrfToken();
        csrfToken = token;
        return token;
      })
      .finally(() => {
        if (csrfRequest === pending) csrfRequest = null;
      });
    csrfRequest = pending;
  }

  return await csrfRequest;
};

apiClient.interceptors.request.use(async (config) => {
  const method = (config.method ?? 'get').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = await getCsrfToken();
    config.headers.set('X-CSRF-TOKEN', token);
  }
  return config;
});
