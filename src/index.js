import { createApp } from './create-app.js';
import { config } from './config.js';

const app = createApp();

// On Vercel the exported app is wrapped in a serverless function;
// locally we start a normal HTTP server.
if (!process.env.VERCEL) {
  app.listen(config.port, () => {
    console.log(`LLD Studio API listening on http://localhost:${config.port}`);
    if (!config.mongoUri) console.warn('MONGODB_URI is not set: copy .env.example to .env and fill it in.');
  });
}

export default app;
