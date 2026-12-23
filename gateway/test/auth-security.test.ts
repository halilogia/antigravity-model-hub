import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { writeSettings } from '../src/settings.js';
import { config } from '../src/config.js';
import { createDashboardHandler } from '../src/dashboard.js';
import { createSession, getSession, clearAllSessions, MAX_SESSIONS } from '../src/auth-sessions.js';

let password = 'dashboard-auth-test-password-0123456789';
const strongPassword = 'dashboard-auth-test-password-new-0123456789';
let server: http.Server;
let dashboard = '';

const basic = () => 'Basic ' + Buffer.from(`admin:${password}`).toString('base64');

before(async () => {
  writeSettings({ DASHBOARD_USER: 'admin', DASHBOARD_PASSWORD: password });
  config.reload();
  server = http.createServer(createDashboardHandler());
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  dashboard = `http://127.0.0.1:${(server.address() as any).port}`;
});

after(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
});

async function login(candidate: string, forwardedFor?: string) {
  return fetch(dashboard + '/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
    },
    body: JSON.stringify({ username: 'admin', password: candidate }),
  });
}

test('session store caps its size, evicts oldest sessions and clears on demand', () => {
  clearAllSessions();
  const tokens = Array.from({ length: MAX_SESSIONS + 5 }, () => createSession('admin').token);
  assert.equal(getSession(tokens[0]), null);
  assert.equal(getSession(tokens[4]), null);
  assert.notEqual(getSession(tokens[5]), null);
  assert.notEqual(getSession(tokens.at(-1)), null);

  clearAllSessions();
  assert.equal(getSession(tokens.at(-1)), null);
});

test('short password configuration returns 400 validation error and preserves credentials', async () => {
  const response = await fetch(dashboard + '/api/auth/configure', {
    method: 'POST',
    headers: { Authorization: basic(), 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'short' }),
  });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /at least 16 characters/);
  assert.equal((await login(password, '198.51.100.20')).status, 200);
});

test('changing the dashboard password invalidates existing sessions', async () => {
  const oldLogin = await login(password, '198.51.100.21');
  assert.equal(oldLogin.status, 200);
  const cookie = (oldLogin.headers.get('set-cookie') || '').split(';')[0];
  assert.equal((await fetch(dashboard + '/api/auth/me', { headers: { cookie } })).status, 200);

  const configured = await fetch(dashboard + '/api/auth/configure', {
    method: 'POST',
    headers: { Authorization: basic(), 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: strongPassword }),
  });
  assert.equal(configured.status, 200);
  password = strongPassword;

  assert.equal((await fetch(dashboard + '/api/auth/me', { headers: { cookie } })).status, 401);
  assert.equal((await login(strongPassword, '198.51.100.21')).status, 200);
});

test('failed logins are rate limited per client and ignore spoofed proxy prefixes', async () => {
  const client = '203.0.113.9';
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await login('wrong-password', client);
    assert.equal(response.status, 401, `attempt ${attempt + 1}`);
  }
  const blocked = await login(password, client);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);

  // A proxy appends the address it observed; an attacker-supplied left entry must not create a new bucket.
  const withPrefix = await login(password, `198.51.100.99, ${client}`);
  assert.equal(withPrefix.status, 429);
  // The untrusted left-most value is not used as the client identity either.
  assert.equal((await login(password, '198.51.100.99')).status, 200);
});
