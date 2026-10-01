import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Run only against a disposable server configured with the budgets in README.
const origin = process.env.TEST_ORIGIN;
const mailDir = process.env.TEST_MAIL_DIR;
assert.ok(origin && mailDir, 'Specify disposable TEST_ORIGIN and TEST_MAIL_DIR');
const cookies = new Map();
let token = '';
let checks = 0;
function check(value, message) {
  assert.ok(value, message);
  console.log('PASS ' + message);
  checks++;
}
function cookieHeader() {
  return [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
}
async function request(path, body, headers = {}) {
  const response = await fetch(origin + '/api' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Cookie: cookieHeader(),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const first = cookie.split(';')[0];
    const separator = first.indexOf('=');
    cookies.set(first.slice(0, separator), first.slice(separator + 1));
  }
  const text = await response.text();
  return { status: response.status, headers: response.headers, data: text ? JSON.parse(text) : null };
}
token = (await request('/csrf')).data.token;
const email = `security-${randomUUID()}@example.test`;
const password = 'Local-Preview!2026';
assert.equal((await request('/auth/register', { email, password, businessName: 'Security fixture', ownerName: 'QA' })).status, 200);
let verification;
for (const name of await readdir(mailDir)) {
  const text = await readFile(resolve(mailDir, name), 'utf8');
  if (text.includes('To: ' + email)) {
    const link = new URL(text.split('\n').find(line => line.startsWith('http')));
    verification = { email, token: link.searchParams.get('token') };
  }
}
assert.ok(verification);
assert.equal((await request('/auth/verify', verification)).status, 200);
assert.equal((await request('/auth/login', { email, password })).status, 200);
token = (await request('/csrf')).data.token;
const throttledAuth = await request('/auth/login', { email, password }, { 'X-Forwarded-For': '203.0.113.10' });
check(throttledAuth.status === 429 && Number(throttledAuth.headers.get('retry-after')) > 0 && throttledAuth.data.error,
  'authentication limit returns JSON and Retry-After; spoofed proxy header cannot bypass it');

const today = (await request('/state')).data.today;
const reportPath = `/reports?from=${today}&to=${today}`;
assert.equal((await request(reportPath)).status, 200);
assert.equal((await request(reportPath)).status, 200);
check((await request(`/export?from=${today}&to=${today}`)).status === 429,
  'reports and exports share a stricter account budget');

const oversized = await request('/customers', { name: 'X'.repeat(70000) });
check(oversized.status === 413 && oversized.data.error, 'oversized JSON body is rejected with 413');
const chunked = await new Promise((resolveResult, reject) => {
  const req = http.request(origin + '/api/customers', {
    method: 'POST', headers: { Cookie: cookieHeader(), 'X-CSRF-TOKEN': token, 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' },
  }, res => {
    res.resume();
    res.on('end', () => resolveResult(res.statusCode));
  });
  req.on('error', reject);
  req.write('{"name":"' + 'X'.repeat(70000));
  req.end('"}');
});
check(chunked === 413, 'chunked requests cannot bypass the server body ceiling');
let writeResponse;
for (let attempt = 0; attempt < 15; attempt++) {
  writeResponse = await request('/customers', { name: 'Rejected fixture' }, { 'X-CSRF-TOKEN': '' });
  if (writeResponse.status === 429) break;
  assert.equal(writeResponse.status, 400);
}
check(writeResponse.status === 429, 'write budget also counts requests with invalid CSRF');
check((await request('/state')).data.customers.length === 0, 'rejected requests leave fixture records unchanged');

let globalResponse;
for (let attempt = 0; attempt < 60; attempt++) {
  globalResponse = await request('/health', undefined, { 'X-Forwarded-For': `203.0.113.${attempt + 1}` });
  if (globalResponse.status === 429) break;
  assert.equal(globalResponse.status, 200);
}
check(globalResponse.status === 429, 'general API limit cannot be bypassed by changing X-Forwarded-For');
check((await fetch(origin + '/')).status !== 429, 'API throttling does not consume the static page budget');
console.log(`${checks} API protection checks passed.`);
