import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { validateDiagram } from '../src/routes/designs.js';
import { createSessionToken, SESSION_COOKIE } from '../src/session.js';

delete process.env.MONGODB_URI;
process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
const app = createApp();

const diagram = (over = {}) => ({
  id: 'd_abc123',
  name: 'Parking Lot',
  nodes: [],
  relations: [],
  notes: '',
  viewport: { x: 0, y: 0, zoom: 1 },
  updatedAt: 1765000000000,
  ...over,
});

test('validateDiagram accepts a well-formed design', () => {
  assert.equal(validateDiagram(diagram(), 'd_abc123'), null);
});

test('validateDiagram rejects bad input', () => {
  assert.match(validateDiagram(null, 'x'), /object/);
  assert.match(validateDiagram(diagram(), 'other'), /match/);
  assert.match(validateDiagram(diagram({ nodes: 'x' }), 'd_abc123'), /nodes/);
  assert.match(validateDiagram(diagram({ name: 'x'.repeat(201) }), 'd_abc123'), /name/);
  assert.match(validateDiagram(diagram({ updatedAt: 'soon' }), 'd_abc123'), /updatedAt/);
});

test('designs API requires sign-in', async () => {
  assert.equal((await request(app).get('/api/designs')).status, 401);
  assert.equal((await request(app).put('/api/designs/d_abc123').send({ diagram: diagram() })).status, 401);
  assert.equal((await request(app).delete('/api/designs/d_abc123')).status, 401);
});

test('signed-in requests reach the database layer (503 without one)', async () => {
  const cookie = `${SESSION_COOKIE}=${createSessionToken('507f1f77bcf86cd799439011')}`;
  const res = await request(app).get('/api/designs').set('Cookie', cookie);
  assert.equal(res.status, 503);
});
