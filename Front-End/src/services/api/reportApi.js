import { apiClient } from './client.js';
import { API_BASE_URL, API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const getReport = async (from, to) => {
  const response = await apiClient.get(API_ENDPOINTS.REPORTS.GET, {
    params: { from, to },
  });
  return response.data;
};

export const getReportExportUrl = (from, to) => {
  const query = new URLSearchParams({ from, to }).toString();
  return `${API_BASE_URL}${API_ENDPOINTS.REPORTS.EXPORT}?${query}`;
};
