import { apiClient } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const createTransaction = async (transaction, submissionKey) => {
  const response = await apiClient.post(API_ENDPOINTS.TRANSACTIONS.CREATE, transaction, {
    headers: { 'Idempotency-Key': submissionKey },
  });
  return response.data;
};

export const voidTransaction = async (id, reason) => {
  const response = await apiClient.post(API_ENDPOINTS.TRANSACTIONS.VOID(id), { reason });
  return response.data || null;
};

export const updateTransactionNotes = async (id, notes) => {
  const response = await apiClient.put(API_ENDPOINTS.TRANSACTIONS.UPDATE_NOTES(id), { notes });
  return response.data || null;
};

export const getTransactionPage = async (page = 1, pageSize = 10, filters = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.TRANSACTIONS.GET_PAGE, {
    params: { page, pageSize, ...filters },
  });
  return response.data;
};

export const getTransactionDetails = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.TRANSACTIONS.GET_DETAILS(id));
  return response.data;
};
