import { apiClient } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const getBusinessOverview = async () => {
  const response = await apiClient.get(API_ENDPOINTS.BUSINESS.GET_OVERVIEW);
  return response.data;
};

export const updateBusiness = async (business) => {
  const response = await apiClient.put(API_ENDPOINTS.BUSINESS.UPDATE, business);
  return response.data || null;
};

export const getAuditPage = async (page = 1, pageSize = 10) => {
  const response = await apiClient.get(API_ENDPOINTS.BUSINESS.GET_AUDITS, {
    params: { page, pageSize },
  });
  return response.data;
};
