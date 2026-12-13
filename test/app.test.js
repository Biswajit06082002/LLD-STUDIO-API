import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/create-app.js';

// These tests run without a database (MONGODB_URI unset).
delete process.env.MONGODB_URI;
const app = createApp();

test('GET /api/health reports missing database configuration', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.db, 'not-configured');
  assert.equal(res.body.status, 'degraded');
});

test('unknown routes return JSON 404', async () => {
  const res = await request(app).get('/api/nope');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Not found');
});

test('security headers are set and Express is not advertised', async () => {
  const res = await request(app).get('/');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.ok(res.headers['x-content-type-options']);
});
