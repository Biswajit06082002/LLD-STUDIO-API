/**
 * Central place for environment configuration.
 * Getters read process.env on access, so tests (and Vercel env changes) are picked up.
 */
export const config = {
  get port() {
    return Number(process.env.PORT) || 3000;
  },
  get mongoUri() {
    return process.env.MONGODB_URI ?? '';
  },
  get dbName() {
    return process.env.MONGODB_DB || 'lld-studio';
  },
  /** OAuth 2.0 Web client ID from Google Cloud Console (public, not a secret). */
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID ?? '';
  },
  /** Long random string used to sign session cookies. Secret. */
  get sessionSecret() {
    return process.env.SESSION_SECRET ?? '';
  },
  /** Sites allowed to make state-changing requests (the frontend reaches us via a rewrite). */
  get allowedOrigins() {
    return (process.env.ALLOWED_ORIGINS ?? 'https://lld-studio-sable.vercel.app,http://localhost:4200')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  /** True on Vercel or when NODE_ENV=production. */
  get isProd() {
    return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  },
};
