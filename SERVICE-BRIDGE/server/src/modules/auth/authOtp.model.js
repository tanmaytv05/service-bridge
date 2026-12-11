import mongoose from 'mongoose';

const authOtpSchema = new mongoose.Schema(
  {
    target: { type: String, required: true, index: true }, // email (lowercased) or 10-digit phone
    channel: { type: String, enum: ['sms', 'email'], required: true },
    purpose: { type: String, enum: ['login', 'reset'], default: 'login', required: true },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    usedAt: { type: Date, default: null },
    invalidatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const AuthOtp = mongoose.model('AuthOtp', authOtpSchema);
