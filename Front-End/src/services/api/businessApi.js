import { localState, localAudits, synchronize } from '../../offline/client.js';
import { apiClient } from './client.js';
import { API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const getBusinessOverview = localState;

export const updateBusiness = async (business) => {
  const response = await apiClient.put(API_ENDPOINTS.BUSINESS.UPDATE, business);
  await synchronize();
  return response.data || null;
};

export const getAuditPage = (page = 1, pageSize = 10) => localAudits(page, pageSize);
