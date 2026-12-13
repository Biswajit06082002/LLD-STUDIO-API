import express from 'express';
import helmet from 'helmet';
import { healthRouter } from './routes/health.js';
import { config } from './config.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Vercel's proxy: correct client IP / https detection
  app.use(helmet());
  // Diagrams are JSON documents; a large design is still well under 2 MB.
  app.use(express.json({ limit: '2mb' }));

  // All endpoints live under /api so the frontend can proxy a single prefix.
  const api = express.Router();
  api.use('/health', healthRouter);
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
