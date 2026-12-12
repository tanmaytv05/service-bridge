import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userRole: { type: String, enum: ['customer', 'professional'], required: true },
    city: { type: String, trim: true, default: '' },
    category: {
      type: String,
      enum: ['booking_help', 'payment_payout', 'kyc_verification', 'safety_sos', 'technical_app', 'other'],
      required: true,
    },
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'], default: 'OPEN', index: true },
    adminReply: { type: String, trim: true, maxlength: 500 },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    repliedAt: Date,
  },
  { timestamps: true }
);

export const SupportTicket = mongoose.model('SupportTicket', schema);
