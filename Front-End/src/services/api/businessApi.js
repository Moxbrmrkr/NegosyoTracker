import { apiClient } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const getBusinessState = async () => {
  const response = await apiClient.get(API_ENDPOINTS.BUSINESS.GET_STATE);
  return response.data;
};

export const updateBusiness = async (business) => {
  const response = await apiClient.put(API_ENDPOINTS.BUSINESS.UPDATE, business);
  return response.data || null;
};
