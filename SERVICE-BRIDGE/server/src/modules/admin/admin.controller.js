import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { Professional, PRO_STATUSES } from '../professionals/professional.model.js';
import { VerificationDocument } from '../professionals/document.model.js';
import { AuditLog } from './auditLog.model.js';
import { VideoVerification } from '../videoVerification/videoVerification.model.js';
import { notify } from '../notifications/notify.js';
import { User } from '../users/user.model.js';
import { Booking } from '../bookings/booking.model.js';
import { Quotation } from '../quotations/quotation.model.js';
import { ServiceCategory } from '../categories/category.model.js';
import { z } from 'zod';

const addSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(/^\d{10}$/),
  city: z.string().trim().min(2).max(60),
  tempPassword: z.string().min(8).regex(/[A-Za-z]/).regex(/\d/),
  categories: z.array(z.string().trim().min(1)).min(1).max(5),
  skills: z.array(z.string().trim().min(1)).max(15).default([]),
  serviceAreas: z.array(z.string().trim().min(1)).max(15).default([]),
  experienceYears: z.coerce.number().int().min(0).max(60).default(0),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
}).refine((v) => (v.lat === undefined) === (v.lng === undefined), { message: 'Enter both latitude and longitude, or leave both blank' });

const RULES = {
  approve: { to: 'approved', from: ['under_review', 'suspended'] },
  reject: { to: 'rejected', from: ['under_review'] },
  suspend: { to: 'suspended', from: ['approved', 'under_review'] },
};

const escapeRx = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const assertDistrictAccess = (req, proCity) => {
  if (req.user.role !== 'district_manager') return;
  const target = String(proCity || '').trim().toLowerCase();
  const mine = String(req.user.managedDistrict || '').trim().toLowerCase();
  if (!mine || target !== mine) {
    throw new ApiError(403, 'You can only manage professionals in your assigned district');
  }
};

export const listProfessionals = asyncHandler(async (req, res) => {
  const status = PRO_STATUSES.includes(req.query.status) ? req.query.status : 'under_review';
  const filter = { status };
  if (req.user.role === 'district_manager') {
    if (!req.user.managedDistrict) throw new ApiError(403, 'No district assigned to your manager account');
    filter.city = new RegExp(`^${escapeRx(req.user.managedDistrict)}$`, 'i');
  }
  const items = await Professional.find(filter).populate('userId', 'name email phone').sort({ updatedAt: 1 }).limit(50);
  res.json({ success: true, data: { items } });
});

export const listCustomers = asyncHandler(async (req, res) => {
  const filter = { role: 'customer', status: { $ne: 'removed' } };
  if (req.user.role === 'district_manager') {
    if (!req.user.managedDistrict) throw new ApiError(403, 'No district assigned to your manager account');
    filter.city = new RegExp(`^${escapeRx(req.user.managedDistrict)}$`, 'i');
  } else if (req.query.city) {
    filter.city = new RegExp(`^${escapeRx(req.query.city)}$`, 'i');
  }
  const items = await User.find(filter)
    .select('name email phone city status createdAt')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ success: true, data: { items } });
});

export const getProfessionalsMap = asyncHandler(async (req, res) => {
  const filter = PRO_STATUSES.includes(req.query.status) ? { status: req.query.status } : { status: { $ne: 'removed' } };
  if (req.user.role === 'district_manager') {
    if (!req.user.managedDistrict) throw new ApiError(403, 'No district assigned to your manager account');
    filter.city = new RegExp(`^${escapeRx(req.user.managedDistrict)}$`, 'i');
  } else if (req.query.city) {
    filter.city = new RegExp(`^${escapeRx(req.query.city)}$`, 'i');
  }
  const items = await Professional.find(filter)
    .select('userId city categories availability status location serviceAreas experienceYears ratingAvg')
    .populate('userId', 'name phone email')
    .sort({ updatedAt: -1 })
    .limit(200);
  res.json({ success: true, data: { items } });
});

export const getProfessional = asyncHandler(async (req, res) => {
  const profile = await Professional.findById(req.params.id)
    .select('+livePhotoData')
    .populate('userId', 'name email phone status')
    .populate('reviewedBy', 'name role');
  if (!profile) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, profile.city);
  const documents = await VerificationDocument.find({ professionalId: profile._id });
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { profile, documents } });
});

export const addProfessional = asyncHandler(async (req, res) => {
  const parsed = addSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Please check the submitted information', parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  const data = parsed.data;
  if (req.user.role === 'district_manager') {
    if (!req.user.managedDistrict) throw new ApiError(403, 'No district assigned to your manager account');
    data.city = req.user.managedDistrict;
  }
  const uniqueCategories = [...new Set(data.categories)];
  if (uniqueCategories.length !== data.categories.length || (await ServiceCategory.countDocuments({ slug: { $in: uniqueCategories }, isActive: true })) !== uniqueCategories.length) {
    throw new ApiError(400, 'Choose valid active service categories');
  }
  if (await User.exists({ $or: [{ email: data.email.toLowerCase() }, { phone: data.phone }] })) throw new ApiError(409, 'An account with this email or phone already exists');

  const user = await User.create({ name: data.name, email: data.email.toLowerCase(), phone: data.phone, city: data.city, password: data.tempPassword, role: 'professional' });
  let profile;
  try {
    profile = await Professional.create({
      userId: user._id, city: data.city, categories: uniqueCategories, skills: data.skills, serviceAreas: data.serviceAreas, experienceYears: data.experienceYears,
      status: 'approved', addedByAdmin: true, addedBy: req.user._id,
      reviewedBy: req.user._id, reviewedAt: new Date(),
      availability: 'available',
      ...(data.lat !== undefined && { location: { type: 'Point', coordinates: [data.lng, data.lat] } }),
    });
    await AuditLog.create({
      adminId: req.user._id,
      action: 'professional_added',
      targetType: 'Professional',
      targetId: profile._id,
      reason: req.user.role === 'district_manager' ? 'Added directly by district manager' : 'Added directly by admin',
    });
    return res.status(201).json({ success: true, data: { profile: await profile.populate('userId', 'name email phone') } });
  } catch (error) {
    if (profile) await Professional.deleteOne({ _id: profile._id });
    await User.deleteOne({ _id: user._id });
    throw error;
  }
});

export const reviewAadhaar = asyncHandler(async (req, res) => {
  const schema = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().min(3).max(300) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Choose approve or reject and enter a note', parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  const p = await Professional.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, p.city);
  if (p.aadhaarStatus !== 'pending') throw new ApiError(409, 'There is no pending Aadhaar check to review');
  if (!p.aadhaarLast4 || !p.aadhaarChecksumValid || !p.livePhotoCapturedAt) throw new ApiError(409, 'A valid Aadhaar check and live photo are required');
  p.aadhaarStatus = parsed.data.decision === 'approve' ? 'approved' : 'rejected';
  p.aadhaarReviewNote = parsed.data.note;
  await p.save();
  await AuditLog.create({ adminId: req.user._id, action: `aadhaar_${parsed.data.decision}`, targetType: 'Professional', targetId: p._id, reason: parsed.data.note });
  await notify(p.userId, { type: 'verification', title: `Aadhaar check ${p.aadhaarStatus}`, body: parsed.data.note, link: '/profile' });
  res.json({ success: true, data: { aadhaarStatus: p.aadhaarStatus, note: p.aadhaarReviewNote } });
});

export const requestDocumentChange = asyncHandler(async (req, res) => {
  const schema = z.object({ note: z.string().trim().min(3).max(300) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'A note explaining the required document change is needed');
  const existing = await Professional.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, existing.city);
  const p = await Professional.findByIdAndUpdate(
    req.params.id,
    { $set: { docChangeRequested: true, docChangeNote: parsed.data.note } },
    { returnDocument: 'after' }
  );
  if (!p) throw new ApiError(404, 'Professional not found');
  await AuditLog.create({ adminId: req.user._id, action: 'request_document_change', targetType: 'Professional', targetId: p._id, reason: parsed.data.note });
  await notify(p.userId, { type: 'verification', title: 'Document update requested', body: parsed.data.note, link: '/profile' });
  res.json({ success: true, data: { docChangeRequested: true, docChangeNote: p.docChangeNote } });
});

export const removeProfessional = asyncHandler(async (req, res) => {
  const schema = z.object({ reason: z.string().trim().min(3).max(300) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'A removal reason is required');
  const p = await Professional.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, p.city);
  if (p.status === 'removed') throw new ApiError(409, 'This professional is already removed');
  if (await Booking.exists({ professionalId: p._id, status: { $in: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'] } })) {
    throw new ApiError(409, 'This professional has active bookings. Complete or cancel them before removal.');
  }
  const user = await User.findById(p.userId);
  p.status = 'removed';
  p.removalReason = parsed.data.reason;
  p.reviewedBy = req.user._id;
  p.reviewedAt = new Date();
  if (user) {
    user.status = 'removed';
    await Promise.all([p.save(), user.save()]);
  } else {
    await p.save();
  }
  const rejected = await Quotation.updateMany({ professionalId: p._id, status: 'submitted' }, { $set: { status: 'rejected' } });
  await AuditLog.create({ adminId: req.user._id, action: 'professional_removed', targetType: 'Professional', targetId: p._id, reason: parsed.data.reason });
  res.json({ success: true, data: { profile: p, rejectedQuotationCount: rejected.modifiedCount } });
});

export const permanentDeleteProfessional = asyncHandler(async (req, res) => {
  const p = await Professional.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, p.city);
  if (p.status !== 'removed') throw new ApiError(409, 'Only removed accounts can be permanently deleted');
  await Promise.all([
    VerificationDocument.deleteMany({ professionalId: p._id }),
    VideoVerification.deleteMany({ professionalId: p._id }),
    Quotation.deleteMany({ professionalId: p._id }),
  ]);
  if (p.userId) {
    await User.deleteOne({ _id: p.userId, status: 'removed' });
  }
  await Professional.deleteOne({ _id: p._id });
  await AuditLog.create({ adminId: req.user._id, action: 'professional_permanently_deleted', targetType: 'Professional', targetId: p._id, reason: p.removalReason || 'Permanent delete of removed account' });
  res.json({ success: true, data: { deletedId: p._id } });
});

export const listDistrictManagers = asyncHandler(async (req, res) => {
  const items = await User.find({ role: 'district_manager', status: { $ne: 'removed' } })
    .select('name email phone city managedDistrict status createdAt')
    .sort({ createdAt: -1 });
  res.json({ success: true, data: { items } });
});

export const createDistrictManager = asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number starting with 6-9'),
    managedDistrict: z.string().trim().min(2).max(60),
    password: z.string().min(8).max(72).regex(/[A-Za-z]/).regex(/\d/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Check the manager details', parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  const d = parsed.data;
  if (await User.exists({ $or: [{ email: d.email.toLowerCase() }, { phone: d.phone }] })) {
    throw new ApiError(409, 'An account with this email or phone already exists');
  }
  const manager = await User.create({
    name: d.name,
    email: d.email.toLowerCase(),
    phone: d.phone,
    password: d.password,
    role: 'district_manager',
    city: d.managedDistrict,
    managedDistrict: d.managedDistrict,
  });
  await AuditLog.create({ adminId: req.user._id, action: 'district_manager_added', targetType: 'User', targetId: manager._id, reason: d.managedDistrict });
  res.status(201).json({ success: true, data: { manager } });
});

export const removeDistrictManager = asyncHandler(async (req, res) => {
  const m = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'district_manager' },
    { $set: { status: 'removed' } },
    { returnDocument: 'after' }
  );
  if (!m) throw new ApiError(404, 'District manager not found');
  await AuditLog.create({ adminId: req.user._id, action: 'district_manager_removed', targetType: 'User', targetId: m._id, reason: m.managedDistrict });
  res.json({ success: true, data: { manager: m } });
});

export const decide = asyncHandler(async (req, res) => {
  const { decision, reason } = req.body;
  const rule = RULES[decision];
  const p = await Professional.findById(req.params.id).select('+aadhaarFingerprint');
  if (!p) throw new ApiError(404, 'Professional not found');
  assertDistrictAccess(req, p.city);
  if (!rule.from.includes(p.status)) throw new ApiError(409, `Cannot ${decision} a professional who is ${p.status}`);
  if (decision === 'approve') {
    if (!p.aadhaarFingerprint || p.aadhaarStatus !== 'approved' || !p.aadhaarChecksumValid) throw new ApiError(409, 'Approve the Aadhaar check before approving this professional');
    if (!p.livePhotoCapturedAt) throw new ApiError(409, 'A saved live photo is required before approval');
    if (!(await VideoVerification.exists({ professionalId: p._id, status: 'COMPLETED', result: 'PASSED' }))) throw new ApiError(409, 'Complete a passed live video verification before approving');
  }
  p.status = rule.to;
  p.rejectionReason = decision === 'approve' ? undefined : reason;
  p.reviewedBy = req.user._id;
  p.reviewedAt = new Date();
  await p.save();
  await AuditLog.create({ adminId: req.user._id, action: decision, targetType: 'Professional', targetId: p._id, reason });
  await notify(p.userId, { type: 'verification', title: `Your profile was ${rule.to}`, body: reason || 'You can now receive customer requests.', link: '/professional' });
  res.json({ success: true, data: { profile: p } });
});

export const listSosAlerts = asyncHandler(async (req, res) => {
  const query = { 'sosAlerts.0': { $exists: true } };
  if (req.user.role === 'district_manager') {
    const mine = String(req.user.managedDistrict || '').trim();
    if (!mine) throw new ApiError(403, 'No district assigned to your manager account');
    const districtPros = await Professional.find({
      city: new RegExp(`^${mine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).select('_id');
    query.professionalId = { $in: districtPros.map((p) => p._id) };
  }

  const items = await Booking.find(query)
    .populate('customerId', 'name phone email city')
    .populate('sosResolvedBy', 'name role')
    .populate({ path: 'professionalId', select: 'city categories userId', populate: { path: 'userId', select: 'name phone email' } })
    .populate('requestId', 'category description address preferredDate preferredTime location')
    .sort({ sosResolvedAt: 1, updatedAt: -1 })
    .limit(50);

  res.json({ success: true, data: { items } });
});

export const resolveSosAlert = asyncHandler(async (req, res) => {
  const schema = z.object({ note: z.string().trim().max(300).optional().default('') });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) throw new ApiError(400, 'Invalid resolution note');

  const booking = await Booking.findById(req.params.bookingId).populate('professionalId', 'city');
  if (!booking || !booking.sosAlerts?.length) throw new ApiError(404, 'SOS alert not found');
  assertDistrictAccess(req, booking.professionalId?.city);
  if (booking.sosResolvedAt) throw new ApiError(409, 'This SOS alert is already resolved');

  booking.sosResolvedAt = new Date();
  booking.sosResolvedBy = req.user._id;
  booking.sosResolutionNote = parsed.data.note || 'SOS emergency resolved';
  await booking.save();

  await AuditLog.create({
    adminId: req.user._id,
    action: 'sos_resolved',
    targetType: 'Booking',
    targetId: booking._id,
    reason: booking.sosResolutionNote,
  });

  res.json({ success: true, data: { booking } });
});
