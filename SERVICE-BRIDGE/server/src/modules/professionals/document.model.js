import mongoose from 'mongoose';

// Supports document reference and compressed photo/xerox copy of Govt Legal ID or certificate.
const documentSchema = new mongoose.Schema(
  {
    professionalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Professional', required: true, index: true },
    docType: { type: String, enum: ['govt_id', 'pcc', 'identity', 'address', 'skill_certificate'], required: true },
    documentRef: { type: String, trim: true, maxlength: 60, default: '' },
    photoData: { type: String, maxlength: 450000, default: '' },
    consentGiven: { type: Boolean, required: true },
    retentionUntil: { type: Date, required: true },
  },
  { timestamps: true }
);

export const VerificationDocument = mongoose.model('VerificationDocument', documentSchema);
