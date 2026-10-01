import { apiClient } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const createCustomer = async (customer) => {
  const response = await apiClient.post(API_ENDPOINTS.CUSTOMERS.CREATE, customer);
  return response.data;
};

export const updateCustomer = async (id, customer) => {
  const response = await apiClient.put(API_ENDPOINTS.CUSTOMERS.UPDATE(id), customer);
  return response.data || null;
};
