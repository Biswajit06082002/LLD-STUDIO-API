import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config.js';
import { requireDb } from '../db.js';
import { User } from '../models/user.js';
import { Design } from '../models/design.js';
import { clearSessionCookie, requireUser, setSessionCookie } from '../session.js';

let googleClient;

/**
 * Verifies a Google Identity Services ID token (signature, expiry, issuer and
 * audience = our client ID) and returns its claims.
 */
async function verifyWithGoogle(credential) {
  googleClient ??= new OAuth2Client();
  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: config.googleClientId,
  });
  return ticket.getPayload();
}

/**
 * @param {{ verifyGoogleToken?: (credential: string) => Promise<object> }} [deps]
 *   Injectable for tests so they don't call Google.
 */
export function createAuthRouter({ verifyGoogleToken = verifyWithGoogle } = {}) {
  const router = Router();

  /** GET /api/auth/config: lets the frontend fetch the (public) client ID at runtime. */
  router.get('/config', (_req, res) => {
    res.json({ googleClientId: config.googleClientId || null });
  });

  /** POST /api/auth/google { credential }: sign in with a Google ID token. */
  router.post('/google', requireDb, async (req, res, next) => {
    try {
      if (!config.googleClientId) {
        return res.status(503).json({ error: 'Google sign-in is not configured' });
      }
      const credential = req.body?.credential;
      if (typeof credential !== 'string' || credential.length > 4096) {
        return res.status(400).json({ error: 'Missing credential' });
      }

      let claims;
      try {
        claims = await verifyGoogleToken(credential);
      } catch {
        return res.status(401).json({ error: 'Invalid Google credential' });
      }
      if (!claims?.sub || !claims.email || claims.email_verified === false) {
        return res.status(401).json({ error: 'Google account email is not verified' });
      }

      const user = await User.findOneAndUpdate(
        { googleId: claims.sub },
        {
          $set: {
            email: claims.email,
            name: claims.name ?? '',
            picture: claims.picture ?? '',
            lastLoginAt: new Date(),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );

      setSessionCookie(res, user.id);
      res.json({ user: user.toPublic() });
    } catch (err) {
      next(err);
    }
  });

  /** GET /api/auth/me: the signed-in user, or 401. */
  router.get('/me', requireUser, requireDb, async (req, res, next) => {
    try {
      const user = await User.findById(req.userId);
      if (!user) {
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Not signed in' });
      }
      res.json({ user: user.toPublic() });
    } catch (err) {
      next(err);
    }
  });

  /** DELETE /api/auth/me: permanently delete the account and all of its designs. */
  router.delete('/me', requireUser, requireDb, async (req, res, next) => {
    try {
      await Design.deleteMany({ userId: req.userId });
      await User.deleteOne({ _id: req.userId });
      clearSessionCookie(res);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  /** POST /api/auth/logout */
  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
