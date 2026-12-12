import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { SupportTicket } from './support.model.js';
import { User } from '../users/user.model.js';
import { AuditLog } from '../admin/auditLog.model.js';
import { notify } from '../notifications/notify.js';

const createSchema = z.object({
  category: z.enum(['booking_help', 'payment_payout', 'kyc_verification', 'safety_sos', 'technical_app', 'other']),
  subject: z.string().trim().min(3, 'Enter a short subject').max(120),
  message: z.string().trim().min(10, 'Describe your issue in at least 10 characters').max(1000),
});

const updateSchema = z
  .object({
    status: z.enum(['IN_PROGRESS', 'RESOLVED']),
    adminReply: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.status === 'IN_PROGRESS' || !!d.adminReply, {
    message: 'A support reply is required when resolving a ticket',
    path: ['adminReply'],
  });

const escapeRx = (s) => String(s || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const router = Router();
router.use(protect);

router.post(
  '/',
  authorize('customer', 'professional'),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const city = String(req.user.city || '').trim();
    const ticket = await SupportTicket.create({
      userId: req.user._id,
      userRole: req.user.role,
      city,
      ...req.body,
    });

    const admins = await User.find({
      status: 'active',
      $or: [
        { role: 'admin' },
        ...(city ? [{ role: 'district_manager', managedDistrict: new RegExp(`^${escapeRx(city)}$`, 'i') }] : []),
      ],
    }).select('_id');

    await Promise.all(
      admins.map((a) =>
        notify(a._id, {
          type: 'complaint',
          title: `Customer Care (${req.user.role})`,
          body: `${req.user.name}: ${req.body.subject}`,
          link: '/admin/complaints',
        })
      )
    );

    res.status(201).json({ success: true, data: { ticket } });
  })
);

router.get(
  '/mine',
  authorize('customer', 'professional'),
  asyncHandler(async (req, res) => {
    const items = await SupportTicket.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: { items } });
  })
);

router.get(
  '/',
  authorize('admin', 'district_manager'),
  asyncHandler(async (req, res) => {
    const filter = ['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(req.query.status) ? { status: req.query.status } : {};
    if (req.user.role === 'district_manager') {
      if (!req.user.managedDistrict) throw new ApiError(403, 'No district assigned to your manager account');
      filter.city = new RegExp(`^${escapeRx(req.user.managedDistrict)}$`, 'i');
    }
    const items = await SupportTicket.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('userId', 'name email phone role city');
    res.json({ success: true, data: { items } });
  })
);

router.patch(
  '/:id',
  authorize('admin', 'district_manager'),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) throw new ApiError(404, 'Support ticket not found');

    if (req.user.role === 'district_manager') {
      const mine = String(req.user.managedDistrict || '').trim().toLowerCase();
      if (!mine || String(ticket.city || '').trim().toLowerCase() !== mine) {
        throw new ApiError(403, 'You can only manage support tickets in your assigned district');
      }
    }

    ticket.status = req.body.status;
    if (req.body.adminReply) ticket.adminReply = req.body.adminReply;
    if (req.body.status === 'RESOLVED') {
      ticket.repliedBy = req.user._id;
      ticket.repliedAt = new Date();
    }
    await ticket.save();

    await AuditLog.create({
      adminId: req.user._id,
      action: `support_${req.body.status.toLowerCase()}`,
      targetType: 'SupportTicket',
      targetId: ticket._id,
      reason: req.body.adminReply || 'Marked in progress',
    });

    await notify(ticket.userId, {
      type: 'complaint',
      title: `Customer Care update: ${ticket.subject}`,
      body: req.body.adminReply || 'Our support team is reviewing your request.',
      link: '/support',
    });

    res.json({ success: true, data: { ticket } });
  })
);

export default router;
