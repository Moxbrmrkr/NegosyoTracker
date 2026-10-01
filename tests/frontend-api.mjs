import assert from 'node:assert/strict';
import axios from '../Front-End/node_modules/axios/index.js';

// Unit tests replace Axios transport; no running API or database is used.
const requests = [];
let transport;
axios.defaults.adapter = async (config) => {
  requests.push(config);
  return await transport(config);
};

const { resetCsrf, ApiError } = await import('../Front-End/src/services/api/client.js');
const { getBusinessOverview, getAuditPage } = await import('../Front-End/src/services/api/businessApi.js');
const { createCustomer, updateCustomer, getCustomerPage, getCustomerDebtPage } = await import('../Front-End/src/services/api/customerApi.js');
const { createTransaction, getTransactionPage, getTransactionDetails } = await import('../Front-End/src/services/api/transactionApi.js');
const { login, logout } = await import('../Front-End/src/services/api/authApi.js');
const { getReport, getReportExportUrl } = await import('../Front-End/src/services/api/reportApi.js');

const response = (config, data) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
const failure = (config, status, data) => {
  throw new axios.AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, {}, {
    data, status, statusText: 'Failure', headers: {}, config,
  });
};
const deferred = () => {
  let resolve;
  const promise = new Promise((complete) => { resolve = complete; });
  return { promise, resolve };
};

let checks = 0;
async function check(description, action) {
  resetCsrf();
  requests.length = 0;
  let timeout;
  try {
    await Promise.race([
      action(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('API unit test timed out')), 5000);
      }),
    ]);
    checks += 1;
    console.log(`PASS ${description}`);
  } finally {
    clearTimeout(timeout);
  }
}

await check('reads return response data and use cookie credentials without a CSRF fetch', async () => {
  transport = async (config) => response(config, { customers: [{ id: 'customer-1' }] });
  const state = await getBusinessOverview();
  assert.equal(state.customers[0].id, 'customer-1');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/overview');
  assert.equal(requests[0].withCredentials, true);
});

await check('concurrent writes share one CSRF fetch and preserve encoded IDs', async () => {
  const started = deferred();
  const release = deferred();
  transport = async (config) => {
    if (config.url === '/csrf') {
      started.resolve();
      await release.promise;
      return response(config, { token: 'shared-token' });
    }
    assert.equal(config.headers.get('X-CSRF-TOKEN'), 'shared-token');
    return response(config, { id: 'customer-1' });
  };
  const first = createCustomer({ name: 'Sample customer' });
  const second = updateCustomer('customer/id', { name: 'Updated customer' });
  await started.promise;
  release.resolve();
  await Promise.all([first, second]);
  assert.equal(requests.filter((item) => item.url === '/csrf').length, 1);
  assert.ok(requests.some((item) => item.url === '/customers/customer%2Fid'));
});

await check('transaction writes preserve the submission key and do not retry failures', async () => {
  transport = async (config) => {
    if (config.url === '/csrf') return response(config, { token: 'write-token' });
    assert.equal(config.headers.get('Idempotency-Key'), 'submission-key');
    assert.equal(config.headers.get('X-CSRF-TOKEN'), 'write-token');
    failure(config, 409, { error: 'Submission already used.' });
  };
  await assert.rejects(createTransaction({ kind: 'Sale', amount: 100 }, 'submission-key'),
    (error) => error instanceof ApiError && error.status === 409 && error.message === 'Submission already used.');
  assert.equal(requests.filter((item) => item.url === '/transactions').length, 1);
});

await check('sign-in and sign-out invalidate the previous CSRF token', async () => {
  let tokens = 0;
  transport = async (config) => config.url === '/csrf'
    ? response(config, { token: `account-token-${++tokens}` })
    : response(config, { message: 'Success' });
  await login({ email: 'test@example.invalid', password: 'Test-only-password' });
  await createCustomer({ name: 'First' });
  await logout();
  await createCustomer({ name: 'Second' });
  assert.equal(tokens, 3);
  const writes = requests.filter((item) => item.url === '/customers');
  assert.equal(writes[0].headers.get('X-CSRF-TOKEN'), 'account-token-2');
  assert.equal(writes[1].headers.get('X-CSRF-TOKEN'), 'account-token-3');
});

await check('a token fetched before an account change is discarded', async () => {
  const started = deferred();
  const release = deferred();
  let tokens = 0;
  transport = async (config) => {
    if (config.url === '/csrf') {
      tokens += 1;
      if (tokens === 1) {
        started.resolve();
        await release.promise;
        return response(config, { token: 'stale-token' });
      }
      return response(config, { token: 'current-token' });
    }
    assert.equal(config.headers.get('X-CSRF-TOKEN'), 'current-token');
    return response(config, { id: 'customer-1' });
  };
  const write = createCustomer({ name: 'Sample' });
  await started.promise;
  resetCsrf();
  release.resolve();
  await write;
  assert.equal(tokens, 2);
});

await check('failed CSRF fetch prevents a write and allows a later attempt', async () => {
  let tokens = 0;
  transport = async (config) => {
    if (config.url === '/csrf') {
      if (++tokens === 1) failure(config, 503, { error: 'Unavailable' });
      return response(config, { token: 'recovered-token' });
    }
    return response(config, { id: 'customer-1' });
  };
  await assert.rejects(createCustomer({ name: 'Sample' }), (error) => error.status === 503);
  assert.equal(requests.filter((item) => item.url === '/customers').length, 0);
  await createCustomer({ name: 'Sample' });
  assert.equal(requests.filter((item) => item.url === '/customers').length, 1);
});

await check('authentication, rate limits, and network errors reject instead of returning an empty list', async () => {
  for (const status of [401, 429]) {
    transport = async (config) => failure(config, status, {});
    await assert.rejects(getBusinessOverview(), (error) => error instanceof ApiError && error.status === status);
  }
  transport = async (config) => { throw new axios.AxiosError('Network failure', 'ERR_NETWORK', config); };
  await assert.rejects(getBusinessOverview(), (error) => error.status === 0 && error.message.includes('reach the server'));
});

await check('report dates use query parameters and export URLs remain same-origin', async () => {
  transport = async (config) => {
    assert.deepEqual(config.params, { from: '2026-10-01', to: '2026-10-02' });
    return response(config, { sales: 100 });
  };
  assert.equal((await getReport('2026-10-01', '2026-10-02')).sales, 100);
  assert.equal(getReportExportUrl('2026-10-01', '2026-10-02'), '/api/export?from=2026-10-01&to=2026-10-02');
});

await check('transaction pages preserve metadata and rate errors preserve Retry-After', async () => {
  transport = async (config) => {
    assert.equal(config.url, '/transactions');
    assert.deepEqual(config.params, { page: 2, pageSize: 25 });
    return response(config, { items: [], page: 2, pageSize: 25, hasMore: false });
  };
  assert.equal((await getTransactionPage(2, 25)).hasMore, false);
  transport = async (config) => {
    throw new axios.AxiosError('Limited', 'ERR_BAD_RESPONSE', config, {}, {
      data: { error: 'Wait before trying again.' }, status: 429,
      headers: { 'retry-after': '30' }, config,
    });
  };
  await assert.rejects(getBusinessOverview(), error => error.status === 429 && error.retryAfterSeconds === 30);
});

await check('page helpers send filters to the server and preserve complete totals', async () => {
  const result = { items: [], page: 2, pageSize: 10, totalCount: 25, activeTotal: 1500, hasMore: true };
  transport = async config => response(config, result);
  assert.deepEqual(await getTransactionPage(2, 10, { kind: 'Sale', status: 'Active', keyword: 'Maria' }), result);
  assert.deepEqual(requests.at(-1).params, { page: 2, pageSize: 10, kind: 'Sale', status: 'Active', keyword: 'Maria' });
  await getCustomerPage(2, 10, { status: 'Unpaid', keyword: 'Maria' });
  assert.equal(requests.at(-1).url, '/customers');
  await getCustomerDebtPage(12, 2, 10, { status: 'Unpaid', date: '2026-10-01', debtId: 24 });
  assert.equal(requests.at(-1).url, '/customers/12/debts');
  assert.equal(requests.at(-1).params.debtId, 24);
  await getTransactionDetails(24);
  assert.equal(requests.at(-1).url, '/transactions/24');
  await getAuditPage(2, 10);
  assert.equal(requests.at(-1).url, '/audits');
  assert.ok(requests.every(config => config.method === 'get'));
});

console.log(`Completed ${checks} frontend API unit checks. No API or database was contacted.`);
