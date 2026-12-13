import mongoose from 'mongoose';

/**
 * One diagram belonging to one user. The browser owns the id (`clientId`), so the
 * same design keeps its identity on every device. Deleted designs are kept as
 * tombstones (deleted: true, data: null) so other devices learn about the delete.
 */
const designSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    clientId: { type: String, required: true },
    name: { type: String, default: '' },
    /** The full Diagram JSON as the frontend stores it. */
    data: { type: mongoose.Schema.Types.Mixed, default: null },
    /** Client-side modification time (ms). Last write wins. */
    updatedAt: { type: Number, required: true },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'savedAt' }, minimize: false },
);

designSchema.index({ userId: 1, clientId: 1 }, { unique: true });

designSchema.methods.toPublic = function toPublic() {
  return { id: this.clientId, updatedAt: this.updatedAt, deleted: this.deleted, diagram: this.data };
};

export const Design = mongoose.models.Design || mongoose.model('Design', designSchema);
