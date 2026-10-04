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
const { apiClient } = await import('../Front-End/src/services/api/client.js');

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
  const state = (await apiClient.get('/offline/snapshot')).data;
  assert.equal(state.customers[0].id, 'customer-1');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/offline/snapshot');
  assert.equal(requests[0].withCredentials, true);
});

await check('concurrent sync writes share one CSRF fetch', async () => {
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
  const first = apiClient.post('/offline/sync', {key: 'first', kind: 'customer-create', data: {name: 'Sample customer'}});
  const second = apiClient.post('/offline/sync', {key: 'second', kind: 'customer-update', entityId: 1, data: {name: 'Updated customer'}});
  await started.promise;
  release.resolve();
  await Promise.all([first, second]);
  assert.equal(requests.filter((item) => item.url === '/csrf').length, 1);
  assert.ok(requests.filter((item) => item.url === '/offline/sync').length === 2);
});

await check('sync transport preserves the operation key and leaves retries to the queue', async () => {
  transport = async (config) => {
    if (config.url === '/csrf') return response(config, { token: 'write-token' });
    assert.equal(JSON.parse(config.data).key, 'submission-key');
    assert.equal(config.headers.get('X-CSRF-TOKEN'), 'write-token');
    failure(config, 409, { error: 'Submission already used.' });
  };
  await assert.rejects(apiClient.post('/offline/sync', {key: 'submission-key', kind: 'transaction-create', data: {kind: 'Sale', amount: 100}}),
    (error) => error instanceof ApiError && error.status === 409 && error.message === 'Submission already used.');
  assert.equal(requests.filter((item) => item.url === '/offline/sync').length, 1);
});

await check('explicit account changes invalidate the previous CSRF token', async () => {
  let tokens = 0;
  transport = async (config) => config.url === '/csrf'
    ? response(config, { token: `account-token-${++tokens}` })
    : response(config, { message: 'Success' });
  await apiClient.post('/auth/login', {email: 'test@example.invalid', password: 'Test-only-password'});
  resetCsrf();
  await apiClient.post('/offline/sync', {kind: 'customer-create', data: {name: 'First'}});
  await apiClient.post('/auth/logout', {});
  resetCsrf();
  await apiClient.post('/offline/sync', {kind: 'customer-create', data: {name: 'Second'}});
  assert.equal(tokens, 3);
  const writes = requests.filter((item) => item.url === '/offline/sync');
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
  const write = apiClient.post('/offline/sync', {kind: 'customer-create', data: {name: 'Sample'}});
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
  await assert.rejects(apiClient.post('/offline/sync', {kind: 'customer-create', data: {name: 'Sample'}}), (error) => error.status === 503);
  assert.equal(requests.filter((item) => item.url === '/offline/sync').length, 0);
  await apiClient.post('/offline/sync', {kind: 'customer-create', data: {name: 'Sample'}});
  assert.equal(requests.filter((item) => item.url === '/offline/sync').length, 1);
});

await check('authentication, rate limits, and network errors reject instead of returning an empty list', async () => {
  for (const status of [401, 429]) {
    transport = async (config) => failure(config, status, {});
    await assert.rejects(apiClient.get('/offline/snapshot'), (error) => error instanceof ApiError && error.status === status);
  }
  transport = async (config) => { throw new axios.AxiosError('Network failure', 'ERR_NETWORK', config); };
  await assert.rejects(apiClient.get('/offline/snapshot'), (error) => error.status === 0 && error.message.includes('reach the server'));
});

await check('transaction pages preserve metadata and rate errors preserve Retry-After', async () => {
  transport = async (config) => {
    assert.equal(config.url, '/transactions');
    assert.deepEqual(config.params, { page: 2, pageSize: 25 });
    return response(config, { items: [], page: 2, pageSize: 25, hasMore: false });
  };
  assert.equal((await apiClient.get('/transactions', {params: {page: 2, pageSize: 25}})).data.hasMore, false);
  transport = async (config) => {
    throw new axios.AxiosError('Limited', 'ERR_BAD_RESPONSE', config, {}, {
      data: { error: 'Wait before trying again.' }, status: 429,
      headers: { 'retry-after': '30' }, config,
    });
  };
  await assert.rejects(apiClient.get('/offline/snapshot'), error => error.status === 429 && error.retryAfterSeconds === 30);
});

await check('offline command payload and response receipt retain mapped IDs', async () => {
  const command = {key: 'stable-key', businessId: 1, kind: 'transaction-create', data: {kind: 'Payment', amount: 25.50, customerId: 12}};
  transport = async config => {
    if (config.url === '/csrf') return response(config, {token: 'sync-token'});
    assert.deepEqual(JSON.parse(config.data), command);
    return response(config, {entryIds: {Payment: 24}});
  };
  assert.equal((await apiClient.post('/offline/sync', command)).data.entryIds.Payment, 24);
});

console.log(`Completed ${checks} frontend API unit checks. No API or database was contacted.`);
