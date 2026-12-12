import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    city: { type: String, trim: true, default: '' },
    isBroadcast: { type: Boolean, default: false },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: true }
);

export const InternalMessage = mongoose.model('InternalMessage', schema);
