import crypto from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../users/user.model.js';
import { AuthOtp } from './authOtp.model.js';
import { env } from '../../config/env.js';
import { protect } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { INDIAN_MOBILE_RE, sendSmsOtp, smsEnabled } from '../../utils/sms.js';
import { emailEnabled, sendEmailOtp } from '../../utils/email.js';
import { createReferralCode } from '../referrals/referralCode.js';
import { Referral } from '../referrals/referral.model.js';

const router = Router();
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(INDIAN_MOBILE_RE, 'Enter a valid 10-digit mobile number starting with 6-9'),
  password: z.string().min(8).max(72).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number').refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes'),
  role: z.enum(['customer', 'professional']),
  city: z.string().trim().min(2).max(60),
  referralCode: z.string().trim().max(16).optional().or(z.literal('')),
  acceptedTerms: z.boolean().refine((accepted) => accepted, 'You must agree to the Terms & Conditions'),
});
const portalSchema = z.enum(['customer', 'professional', 'manager', 'admin', 'user']).optional();
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256), portal: portalSchema });
const phoneOtpRequestSchema = z.object({
  phone: z.string().trim().regex(INDIAN_MOBILE_RE, 'Enter a valid 10-digit mobile number starting with 6-9'),
  portal: portalSchema,
});
const phoneOtpVerifySchema = z.object({
  phone: z.string().trim().regex(INDIAN_MOBILE_RE, 'Enter a valid 10-digit mobile number starting with 6-9'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  portal: portalSchema,
});
const emailOtpVerifySchema = z.object({
  email: z.string().trim().email().max(254),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  portal: portalSchema,
});

const PORTAL_ROLES = {
  customer: ['customer'],
  professional: ['professional'],
  manager: ['district_manager'],
  admin: ['admin'],
  user: ['customer', 'professional'],
};
function assertPortalRole(portal, role) {
  if (!portal || !PORTAL_ROLES[portal]) return;
  if (!PORTAL_ROLES[portal].includes(role)) {
    throw new ApiError(403, 'Access denied. This account cannot sign in on this portal.');
  }
}
const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254),
});
const resetPasswordSchema = z.object({
  email: z.string().trim().email().max(254),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: z.string().min(8).max(72).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number').refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes'),
});

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const hashAuthOtp = (channel, target, otp) =>
  crypto.createHmac('sha256', env.jwtSecret).update(`auth:${channel}:${target}:${otp}`).digest('hex');
const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many sign-in attempts. Wait 15 minutes and try again.' },
});
const isProd = env.nodeEnv === 'production';
const cookieOptions = { httpOnly: true, sameSite: isProd ? 'none' : 'lax', secure: isProd, path: '/', maxAge: 7 * 24 * 60 * 60 * 1000 };
const publicUser = (user) => ({ id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, city: user.city, managedDistrict: user.managedDistrict || '', status: user.status });

async function setSession(res, user) {
  const sid = crypto.randomUUID();
  user.sessionTokenId = sid;
  await user.save();
  const token = jwt.sign({ id: user._id, sid }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
  res.cookie('token', token, cookieOptions);
  return token;
}

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  if (await User.exists({ $or: [{ email }, { phone: req.body.phone }] })) throw new ApiError(409, 'An account with this email or phone already exists');
  const { referralCode: enteredCode, ...registration } = req.body;
  delete registration.acceptedTerms;
  const code = enteredCode?.trim().toUpperCase();
  let referrer = null;
  if (code) {
    if (req.body.role !== 'customer') throw new ApiError(400, 'Referral codes are for customer accounts');
    referrer = await User.findOne({ referralCode: code, role: 'customer', status: 'active' }).select('_id');
    if (!referrer) throw new ApiError(400, 'Referral code not found. Check the code and try again.');
  }
  const user = await User.create({
    ...registration,
    email,
    termsAcceptedAt: new Date(),
    termsVersion: 'demo-v1',
    ...(req.body.role === 'customer' ? { referralCode: createReferralCode() } : {}),
  });
  if (referrer) await Referral.create({ referrerUserId: referrer._id, referredUserId: user._id });
  const token = await setSession(res, user);
  res.status(201).json({ success: true, data: { user: publicUser(user), token } });
}));

router.post('/login', authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(req.body.password))) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  assertPortalRole(req.body.portal, user.role);
  if (env.nodeEnv === 'production' && !emailEnabled() && !env.demoOtpEcho) {
    throw new ApiError(503, 'Email OTP delivery is not configured. Add SMTP credentials before enabling email OTP login.');
  }

  const latest = await AuthOtp.findOne({ target: email, channel: 'email', purpose: 'login' }).sort({ createdAt: -1 });
  if (latest && Date.now() - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait a minute before requesting another email OTP');
  }

  await AuthOtp.updateMany({ target: email, channel: 'email', purpose: 'login', usedAt: null, invalidatedAt: null }, { invalidatedAt: new Date() });
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await AuthOtp.create({ target: email, channel: 'email', purpose: 'login', otpHash: hashAuthOtp('email', email, otp), expiresAt: new Date(Date.now() + OTP_TTL_MS) });

  if (emailEnabled()) {
    await sendEmailOtp({ to: email, name: user.name, otp });
    return res.json({ success: true, data: { requiresOtp: true, delivery: 'email', expiresInMinutes: 5 } });
  }
  console.log(`[DEV EMAIL OTP] login ${email}: ${otp}`);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { requiresOtp: true, delivery: env.nodeEnv === 'production' ? 'demo-only' : 'dev-console', devOtp: otp, expiresInMinutes: 5 } });
}));

router.post('/login/email-otp/verify', authLimiter, validate(emailOtpVerifySchema), asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const rec = await AuthOtp.findOne({ target: email, channel: 'email', purpose: 'login', usedAt: null, invalidatedAt: null }).sort({ createdAt: -1 });
  if (!rec) throw new ApiError(400, 'No active email OTP. Log in again to request a new code.');
  if (rec.expiresAt.getTime() < Date.now()) throw new ApiError(400, 'Email OTP expired. Request a new code.');

  const t = await AuthOtp.findOneAndUpdate(
    { _id: rec._id, usedAt: null, attempts: { $lt: rec.maxAttempts } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!t) throw new ApiError(429, 'Too many wrong attempts. Request a new OTP.');
  if (!safeEqual(hashAuthOtp('email', email, req.body.otp), t.otpHash)) {
    throw new ApiError(400, `Incorrect OTP. ${t.maxAttempts - t.attempts} attempt(s) left.`);
  }

  const consumed = await AuthOtp.findOneAndUpdate({ _id: t._id, usedAt: null }, { usedAt: new Date() });
  if (!consumed) throw new ApiError(409, 'This OTP was already used');

  const user = await User.findOne({ email });
  if (!user || user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  assertPortalRole(req.body.portal, user.role);
  const token = await setSession(res, user);
  res.json({ success: true, data: { user: publicUser(user), token } });
}));

router.post('/login/otp/request', authLimiter, validate(phoneOtpRequestSchema), asyncHandler(async (req, res) => {
  const { phone } = req.body;
  const user = await User.findOne({ phone });
  if (env.nodeEnv === 'production' && !env.demoOtpEcho && (!user || user.status !== 'active')) {
    return res.json({ success: true, data: { delivery: 'if-registered', expiresInMinutes: 5 } });
  }
  if (!user) throw new ApiError(404, 'The entered phone number does not exist');
  if (user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  assertPortalRole(req.body.portal, user.role);
  if (env.nodeEnv === 'production' && !smsEnabled() && !emailEnabled() && !env.demoOtpEcho) {
    throw new ApiError(503, 'OTP delivery is not configured. Add MSG91 or SMTP credentials, or enable DEMO_OTP_ECHO.');
  }

  const latest = await AuthOtp.findOne({ target: phone, channel: 'sms', purpose: 'login' }).sort({ createdAt: -1 });
  if (latest && Date.now() - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait a minute before requesting another OTP');
  }

  await AuthOtp.updateMany({ target: phone, channel: 'sms', purpose: 'login', usedAt: null, invalidatedAt: null }, { invalidatedAt: new Date() });
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await AuthOtp.create({ target: phone, channel: 'sms', purpose: 'login', otpHash: hashAuthOtp('sms', phone, otp), expiresAt: new Date(Date.now() + OTP_TTL_MS) });

  if (smsEnabled()) {
    await sendSmsOtp({ phone, otp });
    return res.json({ success: true, data: { delivery: 'sms', expiresInMinutes: 5 } });
  }
  if (emailEnabled()) {
    await sendEmailOtp({ to: user.email, name: user.name, otp });
    res.set('Cache-Control', 'no-store');
    if (env.demoOtpEcho || env.nodeEnv !== 'production') {
      return res.json({ success: true, data: { delivery: 'email+echo', devOtp: otp, expiresInMinutes: 5 } });
    }
    return res.json({ success: true, data: { delivery: 'email', expiresInMinutes: 5 } });
  }
  console.log(`[DEV SMS OTP] login ${phone}: ${otp}`);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { delivery: env.nodeEnv === 'production' ? 'demo-only' : 'dev-console', devOtp: otp, expiresInMinutes: 5 } });
}));

router.post('/login/otp/verify', authLimiter, validate(phoneOtpVerifySchema), asyncHandler(async (req, res) => {
  const { phone, otp } = req.body;
  const rec = await AuthOtp.findOne({ target: phone, channel: 'sms', purpose: 'login', usedAt: null, invalidatedAt: null }).sort({ createdAt: -1 });
  if (!rec) throw new ApiError(400, 'No active OTP. Request a new code.');
  if (rec.expiresAt.getTime() < Date.now()) throw new ApiError(400, 'OTP expired. Request a new code.');

  const t = await AuthOtp.findOneAndUpdate(
    { _id: rec._id, usedAt: null, attempts: { $lt: rec.maxAttempts } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!t) throw new ApiError(429, 'Too many wrong attempts. Request a new OTP.');
  if (!safeEqual(hashAuthOtp('sms', phone, otp), t.otpHash)) {
    throw new ApiError(400, `Incorrect OTP. ${t.maxAttempts - t.attempts} attempt(s) left.`);
  }

  const consumed = await AuthOtp.findOneAndUpdate({ _id: t._id, usedAt: null }, { usedAt: new Date() });
  if (!consumed) throw new ApiError(409, 'This OTP was already used');

  const user = await User.findOne({ phone });
  if (!user || user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  assertPortalRole(req.body.portal, user.role);
  const token = await setSession(res, user);
  res.json({ success: true, data: { user: publicUser(user), token } });
}));

router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const user = await User.findOne({ email });
  if (env.nodeEnv === 'production' && !env.demoOtpEcho && (!user || user.status !== 'active')) {
    return res.json({ success: true, data: { delivery: 'if-registered', expiresInMinutes: 5 } });
  }
  if (!user) throw new ApiError(404, 'The entered email does not exist');
  if (user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  if (env.nodeEnv === 'production' && !emailEnabled() && !env.demoOtpEcho) {
    throw new ApiError(503, 'Email OTP delivery is not configured. Add SMTP credentials or enable DEMO_OTP_ECHO.');
  }

  const latest = await AuthOtp.findOne({ target: email, channel: 'email', purpose: 'reset' }).sort({ createdAt: -1 });
  if (latest && Date.now() - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
    throw new ApiError(429, 'Please wait a minute before requesting another reset OTP');
  }

  await AuthOtp.updateMany({ target: email, channel: 'email', purpose: 'reset', usedAt: null, invalidatedAt: null }, { invalidatedAt: new Date() });
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await AuthOtp.create({ target: email, channel: 'email', purpose: 'reset', otpHash: hashAuthOtp('reset', email, otp), expiresAt: new Date(Date.now() + OTP_TTL_MS) });

  if (emailEnabled()) {
    await sendEmailOtp({ to: email, name: user.name, otp });
    res.set('Cache-Control', 'no-store');
    if (env.demoOtpEcho || env.nodeEnv !== 'production') {
      return res.json({ success: true, data: { delivery: 'email+echo', devOtp: otp, expiresInMinutes: 5 } });
    }
    return res.json({ success: true, data: { delivery: 'email', expiresInMinutes: 5 } });
  }
  console.log(`[DEV RESET OTP] ${email}: ${otp}`);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { delivery: env.nodeEnv === 'production' ? 'demo-only' : 'dev-console', devOtp: otp, expiresInMinutes: 5 } });
}));

router.post('/reset-password', authLimiter, validate(resetPasswordSchema), asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const rec = await AuthOtp.findOne({ target: email, channel: 'email', purpose: 'reset', usedAt: null, invalidatedAt: null }).sort({ createdAt: -1 });
  if (!rec) throw new ApiError(400, 'No active reset OTP. Request a new code.');
  if (rec.expiresAt.getTime() < Date.now()) throw new ApiError(400, 'Reset OTP expired. Request a new code.');

  const t = await AuthOtp.findOneAndUpdate(
    { _id: rec._id, usedAt: null, attempts: { $lt: rec.maxAttempts } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!t) throw new ApiError(429, 'Too many wrong attempts. Request a new OTP.');
  if (!safeEqual(hashAuthOtp('reset', email, req.body.otp), t.otpHash)) {
    throw new ApiError(400, `Incorrect OTP. ${t.maxAttempts - t.attempts} attempt(s) left.`);
  }

  const consumed = await AuthOtp.findOneAndUpdate({ _id: t._id, usedAt: null }, { usedAt: new Date() });
  if (!consumed) throw new ApiError(409, 'This OTP was already used');

  const user = await User.findOne({ email });
  if (!user || user.status !== 'active') throw new ApiError(403, 'This account is unavailable. Contact an administrator.');
  user.password = req.body.newPassword;
  user.sessionTokenId = crypto.randomUUID();
  await user.save();
  res.json({ success: true, message: 'Password reset successful. You can now log in with your new password.' });
}));

router.get('/session', asyncHandler(async (req, res) => {
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
  const token = req.cookies?.token || bearer;
  if (!token) return res.json({ success: true, data: { user: null } });
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.id);
    if (!user || user.status !== 'active' || (user.sessionTokenId && payload.sid !== user.sessionTokenId)) {
      return res.json({ success: true, data: { user: null } });
    }
    return res.json({ success: true, data: { user: publicUser(user) } });
  } catch {
    return res.json({ success: true, data: { user: null } });
  }
}));
router.get('/me', protect, (req, res) => res.json({ success: true, data: { user: publicUser(req.user) } }));
router.post('/logout', (req, res) => {
  res.clearCookie('token', { httpOnly: true, sameSite: isProd ? 'none' : 'lax', secure: isProd, path: '/' });
  res.json({ success: true, data: { user: null } });
});

export default router;
