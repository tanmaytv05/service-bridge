import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { VideoVerification } from './videoVerification.model.js';
import { Professional } from '../professionals/professional.model.js';
import { User } from '../users/user.model.js';
import { AuditLog } from '../admin/auditLog.model.js';
import { notify } from '../notifications/notify.js';

const router = Router();
router.use(protect);

const requestSchema = z.object({
  preferredSlot: z.string().trim().min(3).max(80).optional().default(''),
});

router.post('/request', authorize('professional'), validate(requestSchema), asyncHandler(async (req, res) => {
  const pro = await Professional.findOne({ userId: req.user._id });
  if (!pro || pro.status !== 'under_review') throw new ApiError(409, 'Submit your profile for review first');
  if (await VideoVerification.exists({ professionalId: pro._id, status: { $in: ['REQUESTED', 'LIVE'] } })) throw new ApiError(409, 'You already have an open interview request');
  const session = await VideoVerification.create({ professionalId: pro._id, preferredSlot: req.body.preferredSlot || '' });
  const admins = await User.find({
    status: 'active',
    $or: [
      { role: 'admin' },
      ...(pro.city ? [{ role: 'district_manager', managedDistrict: new RegExp(`^${String(pro.city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : []),
    ],
  }).select('_id');
  const slotInfo = session.preferredSlot ? ` (Slot: ${session.preferredSlot})` : '';
  await Promise.all(admins.map((a) => notify(a._id, { type: 'video', title: 'Interview requested', body: `${req.user.name} requested an interview${slotInfo}.`, link: '/admin/video' })));
  res.status(201).json({ success: true, data: { session } });
}));

router.get('/mine', authorize('professional'), asyncHandler(async (req, res) => {
  const pro = await Professional.findOne({ userId: req.user._id });
  const session = pro ? await VideoVerification.findOne({ professionalId: pro._id }).sort({ createdAt: -1 }) : null;
  res.json({ success: true, data: { session } });
}));

router.get('/', authorize('admin', 'district_manager'), asyncHandler(async (req, res) => {
  let items = await VideoVerification.find().sort({ createdAt: -1 }).limit(50)
    .populate({ path: 'professionalId', select: 'userId categories city', populate: { path: 'userId', select: 'name' } });
  if (req.user.role === 'district_manager') {
    const mine = String(req.user.managedDistrict || '').trim().toLowerCase();
    items = items.filter((i) => String(i.professionalId?.city || '').trim().toLowerCase() === mine);
  }
  res.json({ success: true, data: { items } });
}));

router.post('/:id/start', authorize('admin', 'district_manager'), asyncHandler(async (req, res) => {
  const existing = await VideoVerification.findById(req.params.id).populate('professionalId', 'city userId');
  if (!existing || existing.status !== 'REQUESTED') throw new ApiError(409, 'This request is not waiting');
  if (req.user.role === 'district_manager') {
    const mine = String(req.user.managedDistrict || '').trim().toLowerCase();
    if (!mine || String(existing.professionalId?.city || '').trim().toLowerCase() !== mine) {
      throw new ApiError(403, 'You can only conduct interviews in your assigned district');
    }
  }
  const s = await VideoVerification.findOneAndUpdate({ _id: req.params.id, status: 'REQUESTED' }, { status: 'LIVE', adminId: req.user._id, startedAt: new Date() }, { returnDocument: 'after' });
  if (!s) throw new ApiError(409, 'This request is not waiting');
  const pro = await Professional.findById(s.professionalId).select('userId');
  if (pro) await notify(pro.userId, { type: 'video', title: 'Your interview is live', body: 'Open your profile and join the interview now.', link: '/profile' });
  res.json({ success: true, data: { session: s } });
}));

router.post('/:id/result', authorize('admin', 'district_manager'), validate(z.object({ result: z.enum(['PASSED', 'FAILED']), notes: z.string().trim().max(500).optional() })), asyncHandler(async (req, res) => {
  const existing = await VideoVerification.findById(req.params.id).populate('professionalId', 'city userId');
  if (!existing || existing.status !== 'LIVE') throw new ApiError(409, 'Only a live session can be completed');
  if (req.user.role === 'district_manager') {
    const mine = String(req.user.managedDistrict || '').trim().toLowerCase();
    if (!mine || String(existing.professionalId?.city || '').trim().toLowerCase() !== mine) {
      throw new ApiError(403, 'You can only complete interviews in your assigned district');
    }
  }
  const s = await VideoVerification.findOneAndUpdate({ _id: req.params.id, status: 'LIVE' }, { status: 'COMPLETED', result: req.body.result, notes: req.body.notes, endedAt: new Date(), adminId: req.user._id }, { returnDocument: 'after' });
  if (!s) throw new ApiError(409, 'Only a live session can be completed');
  await AuditLog.create({ adminId: req.user._id, action: `video_${req.body.result.toLowerCase()}`, targetType: 'VideoVerification', targetId: s._id, reason: req.body.notes });
  const pro = await Professional.findById(s.professionalId).select('userId');
  if (pro) await notify(pro.userId, { type: 'video', title: 'Interview finished', body: req.body.result === 'PASSED' ? 'You passed the interview. An admin will complete your approval.' : 'The interview did not pass. See your profile.', link: '/profile' });
  res.json({ success: true, data: { session: s } });
}));

export default router;
