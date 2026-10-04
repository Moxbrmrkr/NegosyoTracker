import { queueChange, customerPage, debtPage } from '../../offline/client.js';
export const createCustomer = (customer) => queueChange('customer-create', customer);
export const updateCustomer = (id, customer) => queueChange('customer-update', customer, id);
export const getCustomerPage = (page = 1, pageSize = 10, filters = {}) =>
  customerPage(page, pageSize, filters);
export const getCustomerDebtPage = (id, page = 1, pageSize = 10, filters = {}) =>
  debtPage(id, page, pageSize, filters);
