import { localReport, exportLocal } from '../../offline/client.js';
import { apiClient } from './client.js';
import { API_BASE_URL, API_ENDPOINTS } from '../../constants/apiEndpoints.js';

export const getReport = localReport;
export const exportReport = exportLocal;

export const getReportExportUrl = (from, to) => {
  const query = new URLSearchParams({ from, to }).toString();
  return `${API_BASE_URL}${API_ENDPOINTS.REPORTS.EXPORT}?${query}`;
};
