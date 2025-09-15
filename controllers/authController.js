import createError from 'http-errors';
import bcrypt from 'bcryptjs';
import { validationResult, matchedData } from 'express-validator';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { signAccessToken, signRefreshToken, generateJti, saveRefreshToken, revokeToken, isRefreshTokenValid } from '../utils/tokens.js';
import jwt from 'jsonwebtoken';

const sendError = (res, code, message, details=null, status=400) => res.status(status).json({ error: { code, message, details } });




export const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return sendError(res, 'VALIDATION_ERROR', 'Invalid input', errors.array());
  const data = matchedData(req);
  const { email, username, password, name } = data;
  const exists = await User.findOne({ $or: [{ email }, { username }] });
  if (exists) return sendError(res, 'ALREADY_EXISTS', 'Email or username already in use', null, 409);

  const passwordHash = await bcrypt.hash(password, 12);

  // email verification stub
   //const emailVerifyToken = jwt.sign({ email }, 'superSecretKey123!', { expiresIn: '1d' });

   const emailVerifyToken = jwt.sign({ email }, process.env.JWT_ACCESS_SECRET, { expiresIn: '1d' });
     console.log('[email] Verify token (stub):', emailVerifyToken);

  const emailVerifyExpires = new Date(Date.now() + 24*60*60*1000);

  const user = await User.create({ email, username, name: name || '', passwordHash, emailVerifyToken, emailVerifyExpires });
  console.log('[email] Verify token (stub):', emailVerifyToken);

  return res.status(201).json({ message: 'Registered. Please verify email (check server log).', user: user.toJSON() });
};





export const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return sendError(res, 'VALIDATION_ERROR', 'Invalid input', errors.array());

  const { identifier, password } = matchedData(req);
  const user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { username: identifier }] });
  if (!user) return sendError(res, 'INVALID_CREDENTIALS', 'Invalid credentials', null, 401);
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return sendError(res, 'INVALID_CREDENTIALS', 'Invalid credentials', null, 401);

  const accessToken = signAccessToken(user);
  const jti = generateJti();
  const refreshToken = signRefreshToken(user, jti);
  const decoded = jwt.decode(refreshToken);
  await saveRefreshToken({ userId: user._id, token: refreshToken, jti, expires: new Date(decoded.exp * 1000), ip: req.ip });

  setRefreshCookie(res, refreshToken);
return res.json({ accessToken, refreshToken, user: user.toJSON() });
};




export const refresh = async (req, res) => {
  const token = req.body.refreshToken || req.cookies?.refreshToken;
  if (!token) return sendError(res, 'MISSING_TOKEN', 'Refresh token required', null, 401);

  const valid = await isRefreshTokenValid(token);
  if (!valid) return sendError(res, 'INVALID_TOKEN', 'Invalid or expired refresh token', null, 401);
  const { decoded } = valid;

  // rotate: revoke old, create new
  const user = await User.findById(decoded.sub);
  const newJti = generateJti();
  const newRefresh = signRefreshToken(user, newJti);
  await revokeToken(decoded.jti, req.ip, newJti);
  const decodedNew = jwt.decode(newRefresh);
  await saveRefreshToken({ userId: user._id, token: newRefresh, jti: newJti, expires: new Date(decodedNew.exp * 1000), ip: req.ip });

  const accessToken = signAccessToken(user);
  setRefreshCookie(res, newRefresh);
  return res.json({ accessToken });
};




export const logout = async (req, res) => {
  try {
    const token = req.body.refreshToken || req.cookies?.refreshToken;
    if (token) {
      const decoded = jwt.decode(token);
      if (decoded?.jti) {
        await revokeToken(decoded.jti, req.ip, null); 
      }
    }

    // Clear the refresh token cookie
    res.clearCookie('refreshToken', {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production'
    });

    return res.json({ message: 'Logged out successfully' });
  } catch (err) {
    return res.status(500).json({ error: { code: 'LOGOUT_ERROR', message: 'Something went wrong' } });
  }
};





export const me = async (req, res) => {
  
  const user = await User.findById(req.user.id);
  return res.json({ user: user.toJSON() });
};

export const updateMe = async (req, res) => {
  const allowed = ['name', 'username']; // not role or password
  const updates = {};
  for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true });
  return res.json({ user: user.toJSON() });
};



export const changePassword = async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) return sendError(res, 'VALIDATION_ERROR', 'oldPassword and newPassword required');
  const user = await User.findById(req.user.id);
  const ok = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!ok) return sendError(res, 'INVALID_CREDENTIALS', 'Old password incorrect', null, 401);
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();
  // revoke all tokens for user
  await RefreshToken.updateMany({ user: user._id, revoked: false }, { revoked: true });
  clearRefreshCookie(res);
  return res.json({ success: true });
};




export const forgotPassword = async (req, res) => {
  const { identifier } = req.body;
  if (!identifier) return sendError(res, 'VALIDATION_ERROR', 'identifier required');

  const user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { username: identifier }] });
  
  let token = null; // define token here
  if (user) {
    token = jwt.sign({ sub: user._id.toString(), t: 'reset' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '30m' });
    user.resetPasswordToken = token;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    console.log('[email] Password reset token (stub):', token);
  }

  // return token only for testing; in production you might omit it
  return res.json({ 
    message: 'If the account exists, a reset token was issued (stubbed to server log).',
    resetToken: token 
  });
};





export const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) return sendError(res, 'VALIDATION_ERROR', 'token and newPassword required');
  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.sub);
    if (!user || user.resetPasswordToken !== token || user.resetPasswordExpires < new Date()) {
      return sendError(res, 'INVALID_TOKEN', 'Invalid or expired reset token', null, 400);
    }
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    // revoke all refresh tokens
    await RefreshToken.updateMany({ user: user._id, revoked: false }, { revoked: true });
    return res.json({ success: true });
  } catch (e) {
    return sendError(res, 'INVALID_TOKEN', 'Invalid or expired reset token', null, 400);
  }
};



export const verifyEmail = async (req, res) => {
  const { token } = req.body;
  if (!token) return sendError(res, 'VALIDATION_ERROR', 'token required');

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    // Use sub (user ID) instead of email
    const user = await User.findOne({ _id: decoded.sub, emailVerifyToken: token });

    if (!user || user.emailVerifyExpires < new Date()) {
      return sendError(res, 'INVALID_TOKEN', 'Invalid or expired verification token', null, 400);
    }

    user.isEmailVerified = true;
    user.emailVerifyToken = undefined;
    user.emailVerifyExpires = undefined;
    await user.save();

    return res.json({ success: true });
  } catch (e) {
    return sendError(res, 'INVALID_TOKEN', 'Invalid or expired verification token', null, 400);
  }
};




export const setRefreshCookie = (res, token) => {
  const secure = String(process.env.COOKIE_SECURE || 'false') === 'true';
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30d (approx)
  });
};

export const clearRefreshCookie = (res) => {
  res.clearCookie('refreshToken', { httpOnly: true, sameSite: 'strict', path: '/' });
};
