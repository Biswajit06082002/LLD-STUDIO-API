import express from 'express';
import helmet from 'helmet';
import { healthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createDesignsRouter } from './routes/designs.js';
import { readSession } from './session.js';
import { config } from './config.js';

/**
 * Rejects state-changing requests that come from another site's page.
 * The session cookie is SameSite=Lax already; this is a second, explicit check.
 */
function sameOriginWrites(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser clients (curl, tests) don't send Origin
  if (config.allowedOrigins.includes(origin)) return next();
  try {
    if (new URL(origin).host === req.headers.host) return next();
  } catch {
    /* malformed Origin: fall through */
  }
  res.status(403).json({ error: 'Cross-site request blocked' });
}

/** @param {Parameters<typeof createAuthRouter>[0]} [deps] */
export function createApp(deps = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Vercel's proxy: correct client IP / https detection
  app.use(helmet());
  // Diagrams are JSON documents; a large design is still well under 2 MB.
  app.use(express.json({ limit: '2mb' }));

  // All endpoints live under /api so the frontend can proxy a single prefix.
  const api = express.Router();
  api.use(sameOriginWrites, readSession);
  api.use('/health', healthRouter);
  api.use('/auth', createAuthRouter(deps));
  api.use('/designs', createDesignsRouter());
  app.use('/api', api);

  app.get('/', (_req, res) => res.json({ name: 'lld-studio-api', docs: '/api/health' }));

  // 404 for anything else
  app.use((req, res) => res.status(404).json({ error: 'Not found', path: req.path }));

  // Central error handler: JSON responses, no stack traces in production.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error('[error]', err);
    res.status(status).json({
      error: status >= 500 && config.isProd ? 'Internal server error' : err.message,
    });
  });

  return app;
}

/**
 * Vercel entrypoint: Vercel's Express support needs the entry file to import
 * express and default-export the app. Locally (`npm run dev`) we listen instead.
 */
const app = createApp();

if (!process.env.VERCEL && !process.env.NODE_TEST_CONTEXT) {
  app.listen(config.port, () => {
    console.log(`LLD Studio API listening on http://localhost:${config.port}`);
    if (!config.mongoUri) console.warn('MONGODB_URI is not set: copy .env.example to .env and fill it in.');
  });
}

export default app;
