export const API_BASE_URL = '/api';

export const API_ENDPOINTS = {
  SYSTEM: {
    CSRF: '/csrf',
  },
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    FORGOT_PASSWORD: '/auth/forgot',
    VERIFY_EMAIL: '/auth/verify',
    RESET_PASSWORD: '/auth/reset',
    LOGOUT: '/auth/logout',
    CHANGE_PASSWORD: '/auth/password',
  },
  BUSINESS: {
    GET_STATE: '/state',
    UPDATE: '/business',
  },
  CUSTOMERS: {
    CREATE: '/customers',
    UPDATE: (id) => `/customers/${encodeURIComponent(id)}`,
  },
  TRANSACTIONS: {
    GET_PAGE: '/transactions',
    CREATE: '/transactions',
    VOID: (id) => `/transactions/${encodeURIComponent(id)}/void`,
    UPDATE_NOTES: (id) => `/transactions/${encodeURIComponent(id)}/notes`,
  },
  REPORTS: {
    GET: '/reports',
    EXPORT: '/export',
  },
};
