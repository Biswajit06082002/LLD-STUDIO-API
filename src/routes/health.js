import { Router } from 'express';
import { isDbConfigured, pingDb } from '../db.js';

export const healthRouter = Router();

/**
 * GET /api/health
 * 200 when the API and database are reachable, 503 otherwise.
 * Never exposes connection details.
 */
healthRouter.get('/', async (_req, res) => {
  const body = { status: 'ok', db: 'connected', dbLatencyMs: null, time: new Date().toISOString() };
  if (!isDbConfigured()) {
    return res.status(503).json({ ...body, status: 'degraded', db: 'not-configured' });
  }
  try {
    body.dbLatencyMs = await pingDb();
    res.json(body);
  } catch (err) {
    console.error('[health] database check failed:', err.message);
    res.status(503).json({ ...body, status: 'degraded', db: 'unreachable' });
  }
});
