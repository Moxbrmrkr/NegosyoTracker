import { resumeAfterLogin, signOutLocal } from '../../offline/client.js';
import { apiClient, resetCsrf } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const login = async (credentials) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.LOGIN, credentials);
  resetCsrf();
  await resumeAfterLogin();
  return response.data || null;
};

export const registerAccount = async (account) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.REGISTER, account);
  return response.data || null;
};

export const requestPasswordReset = async (email) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, { email });
  return response.data || null;
};

export const verifyEmail = async (verification) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.VERIFY_EMAIL, verification);
  return response.data || null;
};

export const resetPassword = async (passwordReset) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.RESET_PASSWORD, passwordReset);
  return response.data || null;
};

export const logout = async () => {
  await signOutLocal();
  try {
    await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT, {});
  } catch {
    /* The local workspace stays locked even if the network is unavailable. */
  }
  resetCsrf();
};

export const changePassword = async (passwords) => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, passwords);
  resetCsrf();
  return response.data || null;
};
