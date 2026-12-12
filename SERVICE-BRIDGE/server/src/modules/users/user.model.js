import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  phone: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: true, minlength: 8, select: false },
  role: { type: String, enum: ['customer', 'professional', 'district_manager', 'admin'], required: true },
  city: { type: String, required: true, trim: true, maxlength: 60 },
  managedDistrict: { type: String, trim: true, maxlength: 60, default: '' },
  status: { type: String, enum: ['active', 'suspended', 'removed'], default: 'active', index: true },
  referralCode: { type: String, trim: true, uppercase: true, unique: true, sparse: true, maxlength: 16 },
  termsAcceptedAt: { type: Date, default: null },
  termsVersion: { type: String, default: null, maxlength: 40 },
  sessionTokenId: { type: String, default: '' },
}, { timestamps: true });

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});
userSchema.methods.comparePassword = function comparePassword(candidate) { return bcrypt.compare(candidate, this.password); };
userSchema.set('toJSON', { transform(_doc, value) { delete value.password; delete value.__v; return value; } });

export const User = mongoose.model('User', userSchema);
