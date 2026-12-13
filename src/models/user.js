import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    /** Google's stable account id (`sub` claim). Emails can change; this can't. */
    googleId: { type: String, required: true, unique: true },
    email: { type: String, required: true },
    name: { type: String, default: '' },
    picture: { type: String, default: '' },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

/** Shape sent to the browser. */
userSchema.methods.toPublic = function toPublic() {
  return { id: this.id, email: this.email, name: this.name, picture: this.picture };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
