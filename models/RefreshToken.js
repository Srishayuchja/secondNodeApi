import mongoose from 'mongoose';

const RefreshTokenSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  jti: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true },
  expires: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
  replacedBy: { type: String }, // jti of new token
  createdByIp: { type: String },
  revokedByIp: { type: String },
}, { timestamps: true });

export const RefreshToken = mongoose.model('RefreshToken', RefreshTokenSchema);
