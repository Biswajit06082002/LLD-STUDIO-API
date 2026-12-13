/** Central place for environment configuration. */
export const config = {
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI ?? '',
  dbName: process.env.MONGODB_DB || 'lld-studio',
  /** True on Vercel or when NODE_ENV=production. */
  isProd: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
};
