import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    firebaseUid: { type: String, required: true, unique: true },
    name: { type: String, default: '', trim: true, maxlength: 120 },
    email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
    favorites: {
      type: [String],
      default: [],
      validate: (favorites) =>
        favorites.length <= 200 &&
        favorites.every((favorite) => favorite.length > 0 && favorite.length <= 120),
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', UserSchema);
