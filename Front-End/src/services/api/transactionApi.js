import { queueChange, transactionPage, transactionDetails } from '../../offline/client.js';
export const createTransaction = (transaction, submissionKey) =>
  queueChange('transaction-create', transaction, null, submissionKey);
export const voidTransaction = (id, reason) => queueChange('void', { reason }, id);
export const updateTransactionNotes = (id, notes) => queueChange('notes', { notes }, id);
export const getTransactionPage = (page = 1, pageSize = 10, filters = {}) =>
  transactionPage(page, pageSize, filters);
export const getTransactionDetails = (id) => transactionDetails(id);
