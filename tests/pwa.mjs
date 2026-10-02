import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const publicRoot = new URL('../Front-End/public/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', publicRoot), 'utf8'));
assert.equal(manifest.start_url, '/');
assert.equal(manifest.id, '/');
assert.equal(manifest.scope, '/');
assert.equal(manifest.display, 'standalone');
for (const icon of manifest.icons) {
  const png = await readFile(new URL(icon.src.slice(1), publicRoot));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes);
}
const appleIcon = await readFile(new URL('icons/apple-touch-icon.png', publicRoot));
assert.equal(appleIcon.readUInt32BE(16), 180);
console.log('PASS standalone launch uses the root URL and valid Android/iPhone icon sizes');

const source = await readFile(new URL('service-worker.js', publicRoot), 'utf8');
const listeners = {};
const added = [];
const deleted = [];
const cache = {
  add: async (url) => added.push(url),
  match: async (url) => url === '/offline.html' ? new Response('Offline notice') : undefined,
};
let network = async () => new Response('Live page');
const context = {
  self: {
    location: { origin: 'https://beta.example.test' },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    clients: { claim: async () => {} },
  },
  caches: {
    open: async () => cache,
    keys: async () => ['negosyo-offline-v0', 'negosyo-offline-v1', 'another-app'],
    delete: async (key) => deleted.push(key),
  },
  URL,
  Response,
  fetch: (...args) => network(...args),
};
vm.runInNewContext(source, context);
let work;
listeners.install({ waitUntil: (promise) => { work = promise; } });
await work;
assert.deepEqual(added, ['/offline.html']);
console.log('PASS install caches only the public offline notice');
listeners.activate({ waitUntil: (promise) => { work = promise; } });
await work;
assert.deepEqual(deleted, ['negosyo-offline-v0']);
console.log('PASS activation removes only obsolete caches belonging to this app');

function dispatch(url, method = 'GET', mode = 'navigate') {
  let response;
  listeners.fetch({ request: { url, method, mode }, respondWith: (promise) => { response = promise; } });
  return response;
}
for (const [url, method, mode] of [
  ['https://beta.example.test/api', 'GET', 'navigate'],
  ['https://beta.example.test/api/state', 'GET', 'navigate'],
  ['https://beta.example.test/api/transactions', 'POST', 'navigate'],
  ['https://beta.example.test/api/auth/login', 'POST', 'cors'],
  ['https://beta.example.test/assets/app.js', 'GET', 'cors'],
  ['https://other.example.test/', 'GET', 'navigate'],
]) assert.equal(dispatch(url, method, mode), undefined);
console.log('PASS API reads, writes, assets, and other origins are never intercepted or queued');

const accountUrl = 'https://beta.example.test/?action=verify&email=test%40example.test&token=sample';
network = async (request, options) => {
  assert.equal(request.url, accountUrl);
  assert.equal(options.cache, 'no-store');
  return new Response('Live account page');
};
assert.equal(await (await dispatch(accountUrl)).text(), 'Live account page');
assert.deepEqual(added, ['/offline.html']);
console.log('PASS account navigation preserves its link and never stores tokens or pages');
network = async () => new Response('Rate limited', { status: 429 });
assert.equal((await dispatch(accountUrl)).status, 429);
console.log('PASS HTTP errors remain visible instead of being disguised as offline success');
network = async () => { throw new TypeError('Network unavailable'); };
assert.equal(await (await dispatch(accountUrl)).text(), 'Offline notice');
assert.deepEqual(added, ['/offline.html']);
console.log('PASS failed navigation shows the public offline notice without caching records');
console.log('Completed 7 PWA checks. Home-screen installation requires a device check after deployment.');
