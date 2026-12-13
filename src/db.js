import dns from 'node:dns';
import mongoose from 'mongoose';
import { config } from './config.js';

mongoose.set('strictQuery', true);

/**
 * Atlas `mongodb+srv://` URIs need a DNS SRV lookup. On some Windows machines
 * Node only sees 127.0.0.1 as its DNS server (nothing listens there), so the
 * lookup fails with `querySrv ECONNREFUSED`. Fall back to public resolvers in
 * that case; DNS_SERVERS (comma-separated) overrides. Linux/Vercel is unaffected.
 */
const loopbackOnly = dns.getServers().every((s) => /^(127\.|::1$|\[::1\])/.test(s));
const dnsOverride = process.env.DNS_SERVERS?.split(',').map((s) => s.trim()).filter(Boolean);
if (dnsOverride?.length) dns.setServers(dnsOverride);
else if (loopbackOnly) dns.setServers(['1.1.1.1', '8.8.8.8']);

/**
 * One shared connection per process.
 * On Vercel the same function instance handles many requests, so we keep the
 * connection (and the in-flight connect promise) in module scope and reuse it.
 */
let connecting = null;

export function isDbConfigured() {
  return Boolean(config.mongoUri);
}

export async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!isDbConfigured()) {
    const err = new Error('MONGODB_URI is not set');
    err.status = 503;
    throw err;
  }
  if (!connecting) {
    connecting = mongoose
      .connect(config.mongoUri, {
        dbName: config.dbName,
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 5, // free Atlas tier allows ~500 connections; keep each instance small
      })
      .catch((err) => {
        connecting = null; // allow a retry on the next request
        throw err;
      });
  }
  await connecting;
  return mongoose.connection;
}

/** Express middleware: make sure the database is connected before the route runs. */
export async function requireDb(_req, _res, next) {
  try {
    await connectDb();
    next();
  } catch (err) {
    err.status ??= 503;
    next(err);
  }
}

/** Round-trip to the database; returns latency in ms. */
export async function pingDb() {
  const conn = await connectDb();
  const started = Date.now();
  await conn.db.admin().ping();
  return Date.now() - started;
}
