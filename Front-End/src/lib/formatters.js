export const money = (n) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 2,
  }).format(n || 0);
export const shortDate = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
export const addDays = (d, n) => {
  const t = new Date(d + 'T12:00:00');
  t.setDate(t.getDate() + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

export const paymentMethodLabel = (method) =>
  ({
    'Bank transfer': 'Bank Transfer',
    'Credit card': 'Credit Card',
    'Debit card': 'Debit Card',
  })[method] || method;
