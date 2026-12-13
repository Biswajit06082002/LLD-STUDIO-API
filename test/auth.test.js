import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createSessionToken, readSessionToken, SESSION_COOKIE } from '../src/session.js';

// No database in these tests; a fixed secret so cookies can be signed.
delete process.env.MONGODB_URI;
process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';

const app = createApp({ verifyGoogleToken: async () => ({ sub: '1', email: 'a@example.com' }) });

test('session tokens round-trip and reject tampering or expiry', () => {
  const now = Date.now();
  const token = createSessionToken('user-123', now);
  assert.equal(readSessionToken(token, now), 'user-123');

  const [payload, mac] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 'someone-else', exp: 9e9 })).toString('base64url');
  assert.equal(readSessionToken(`${forged}.${mac}`, now), null);
  assert.equal(readSessionToken(`${payload}.x${mac.slice(1)}`, now), null);
  assert.equal(readSessionToken('garbage', now), null);

  const later = now + 31 * 24 * 3600 * 1000;
  assert.equal(readSessionToken(token, later), null);
});

test('GET /api/auth/config exposes only the public client id', async () => {
  const res = await request(app).get('/api/auth/config');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { googleClientId: 'test-client.apps.googleusercontent.com' });
});

test('GET /api/auth/me is 401 without a session', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.equal(res.status, 401);
});

test('GET /api/auth/me ignores a forged cookie', async () => {
  const res = await request(app)
    .get('/api/auth/me')
    .set('Cookie', `${SESSION_COOKIE}=eyJ1aWQiOiJ4In0.forged`);
  assert.equal(res.status, 401);
});

test('POST /api/auth/logout clears the cookie', async () => {
  const res = await request(app).post('/api/auth/logout');
  assert.equal(res.status, 204);
  const cookie = res.headers['set-cookie']?.join(';') ?? '';
  assert.match(cookie, new RegExp(`${SESSION_COOKIE}=;`));
  assert.match(cookie, /HttpOnly/i);
});

test('cross-site POSTs are blocked; the app origin is allowed', async () => {
  const blocked = await request(app).post('/api/auth/logout').set('Origin', 'https://evil.example');
  assert.equal(blocked.status, 403);

  const allowed = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'https://lld-studio-sable.vercel.app');
  assert.equal(allowed.status, 204);
});

test('POST /api/auth/google needs the database', async () => {
  const res = await request(app).post('/api/auth/google').send({ credential: 'x' });
  assert.equal(res.status, 503);
});

test('DELETE /api/auth/me requires sign-in and blocks cross-site calls', async () => {
  assert.equal((await request(app).delete('/api/auth/me')).status, 401);
  const res = await request(app).delete('/api/auth/me').set('Origin', 'https://evil.example');
  assert.equal(res.status, 403);
});
