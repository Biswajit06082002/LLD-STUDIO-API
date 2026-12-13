import { Router } from 'express';
import { requireDb } from '../db.js';
import { Design } from '../models/design.js';
import { requireUser } from '../session.js';

export const MAX_DESIGNS_PER_USER = 300;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Returns an error message, or null when `diagram` looks like a valid design for `id`. */
export function validateDiagram(diagram, id) {
  if (!diagram || typeof diagram !== 'object' || Array.isArray(diagram)) return 'diagram must be an object';
  if (diagram.id !== id) return 'diagram.id must match the URL';
  if (typeof diagram.name !== 'string' || diagram.name.length > 200) return 'diagram.name must be a string (max 200)';
  if (!Array.isArray(diagram.nodes) || diagram.nodes.length > 1000) return 'diagram.nodes must be an array (max 1000)';
  if (!Array.isArray(diagram.relations) || diagram.relations.length > 5000)
    return 'diagram.relations must be an array (max 5000)';
  if (!Number.isFinite(diagram.updatedAt)) return 'diagram.updatedAt must be a number';
  return null;
}

export function createDesignsRouter() {
  const router = Router();
  router.use(requireUser, requireDb);

  /**
   * GET /api/designs: every design of the signed-in user, including tombstones,
   * so a device can apply deletes made elsewhere.
   */
  router.get('/', async (req, res, next) => {
    try {
      const docs = await Design.find({ userId: req.userId }).sort({ updatedAt: -1 });
      res.json({ designs: docs.map((d) => d.toPublic()) });
    } catch (err) {
      next(err);
    }
  });

  /**
   * PUT /api/designs/:id { diagram }: create or update. Last write wins on the
   * client's updatedAt; an older write gets 409 with the newer server copy.
   */
  router.put('/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!ID_RE.test(id)) return res.status(400).json({ error: 'Invalid design id' });
      const diagram = req.body?.diagram;
      const problem = validateDiagram(diagram, id);
      if (problem) return res.status(400).json({ error: problem });

      const existing = await Design.findOne({ userId: req.userId, clientId: id });
      if (existing && existing.updatedAt > diagram.updatedAt) {
        return res.status(409).json({ error: 'A newer version exists', design: existing.toPublic() });
      }
      if (!existing) {
        const count = await Design.countDocuments({ userId: req.userId, deleted: false });
        if (count >= MAX_DESIGNS_PER_USER) {
          return res.status(413).json({ error: `Limit of ${MAX_DESIGNS_PER_USER} designs reached` });
        }
      }

      const saved = await Design.findOneAndUpdate(
        { userId: req.userId, clientId: id },
        { $set: { name: diagram.name, data: diagram, updatedAt: diagram.updatedAt, deleted: false } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      res.json({ design: { id: saved.clientId, updatedAt: saved.updatedAt } });
    } catch (err) {
      next(err);
    }
  });

  /** DELETE /api/designs/:id?at=<ms>: leaves a tombstone so other devices delete it too. */
  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!ID_RE.test(id)) return res.status(400).json({ error: 'Invalid design id' });
      const at = Number(req.query.at) || Date.now();
      await Design.findOneAndUpdate(
        { userId: req.userId, clientId: id },
        { $set: { deleted: true, data: null, name: '', updatedAt: at } },
        { upsert: true, setDefaultsOnInsert: true },
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
