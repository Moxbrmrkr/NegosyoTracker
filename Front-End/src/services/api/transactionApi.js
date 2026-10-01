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
