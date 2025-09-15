import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { RefreshToken } from '../models/RefreshToken.js';

export const signAccessToken = (user) => {
  const payload = { sub: user._id.toString(), username: user.username, email: user.email };
  const secret = process.env.JWT_ACCESS_SECRET;
  const expiresIn = process.env.ACCESS_TOKEN_TTL || '1h';
  return jwt.sign(payload, secret, { expiresIn });
};

export const generateJti = () => crypto.randomBytes(16).toString('hex');

export const signRefreshToken = (user, jti) => {
  const payload = { sub: user._id.toString(), jti };
  const secret = process.env.JWT_REFRESH_SECRET;
  const expiresIn = process.env.REFRESH_TOKEN_TTL || '30d';
  return jwt.sign(payload, secret, { expiresIn });
};

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const saveRefreshToken = async ({ userId, token, jti, expires, ip }) => {
  const tokenHash = hashToken(token);
  const doc = await RefreshToken.create({ user: userId, tokenHash, jti, expires, createdByIp: ip });
  return doc;
};

export const revokeToken = async (jti, ip, replacedBy) => {
  await RefreshToken.findOneAndUpdate({ jti }, { revoked: true, revokedByIp: ip, replacedBy });
};

export const isRefreshTokenValid = async (token) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const tokenHash = hashToken(token);
    const doc = await RefreshToken.findOne({ jti: decoded.jti, tokenHash, user: decoded.sub });
    if (!doc || doc.revoked) return null;
    return { decoded, doc };
  } catch (e) { return null; }
};
