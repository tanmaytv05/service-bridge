import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { InternalMessage } from './message.model.js';
import { User } from '../users/user.model.js';
import { notify } from '../notifications/notify.js';

const escapeRx = (s) => String(s || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendSchema = z.object({
  recipientId: z.string().trim().optional(),
  recipientIds: z.array(z.string().trim().min(1)).optional(),
  body: z.string().trim().min(1, 'Enter a message').max(1000),
}).refine((d) => !!d.recipientId || (d.recipientIds && d.recipientIds.length > 0), {
  message: 'Select at least one recipient',
  path: ['recipientId'],
});

async function getAllowedContacts(user) {
  if (user.role === 'admin') {
    const managers = await User.find({ role: 'district_manager', status: 'active' })
      .select('name role city managedDistrict')
      .sort({ name: 1 });
    return {
      contacts: managers,
      broadcasts: managers.length ? [{ id: 'ALL_MANAGERS', label: 'All District Managers (Broadcast)' }] : [],
    };
  }

  if (user.role === 'district_manager') {
    const district = String(user.managedDistrict || '').trim();
    const admins = await User.find({ role: 'admin', status: 'active' }).select('name role city').sort({ name: 1 });
    const pros = district
      ? await User.find({ role: 'professional', status: 'active', city: new RegExp(`^${escapeRx(district)}$`, 'i') })
          .select('name role city')
          .sort({ name: 1 })
      : [];
    return {
      contacts: [...admins, ...pros],
      broadcasts: pros.length ? [{ id: 'ALL_DISTRICT_PROS', label: `All ${district} Professionals (Broadcast)` }] : [],
    };
  }

  if (user.role === 'professional') {
    const city = String(user.city || '').trim();
    const managers = city
      ? await User.find({ role: 'district_manager', status: 'active', managedDistrict: new RegExp(`^${escapeRx(city)}$`, 'i') })
          .select('name role city managedDistrict')
          .sort({ name: 1 })
      : [];
    const fallbackAdmins = managers.length === 0 ? await User.find({ role: 'admin', status: 'active' }).select('name role city') : [];
    return { contacts: [...managers, ...fallbackAdmins], broadcasts: [] };
  }

  return { contacts: [], broadcasts: [] };
}

const router = Router();
router.use(protect, authorize('admin', 'district_manager', 'professional'));

router.get(
  '/contacts',
  asyncHandler(async (req, res) => {
    const data = await getAllowedContacts(req.user);
    res.json({ success: true, data });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await InternalMessage.find({
      $or: [{ senderId: req.user._id }, { recipientId: req.user._id }],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('senderId', 'name role city managedDistrict')
      .populate('recipientId', 'name role city managedDistrict');
    res.json({ success: true, data: { items } });
  })
);

router.post(
  '/',
  validate(sendSchema),
  asyncHandler(async (req, res) => {
    const { recipientId, recipientIds, body } = req.body;
    const { contacts, broadcasts } = await getAllowedContacts(req.user);

    let targets = [];
    let isBroadcast = false;

    if (Array.isArray(recipientIds) && recipientIds.length > 0) {
      const uniqueIds = [...new Set(recipientIds.map(String))];
      targets = uniqueIds.map((id) => {
        const match = contacts.find((c) => String(c._id) === id);
        if (!match) throw new ApiError(403, 'You cannot message one or more selected users');
        return match;
      });
      isBroadcast = targets.length > 1;
    } else if (broadcasts.some((b) => b.id === recipientId)) {
      isBroadcast = true;
      if (recipientId === 'ALL_MANAGERS') {
        targets = contacts.filter((c) => c.role === 'district_manager');
      } else if (recipientId === 'ALL_DISTRICT_PROS') {
        targets = contacts.filter((c) => c.role === 'professional');
      }
    } else {
      const match = contacts.find((c) => String(c._id) === String(recipientId));
      if (!match) throw new ApiError(403, 'You cannot message that user');
      targets = [match];
    }

    if (targets.length === 0) throw new ApiError(400, 'No active recipients found');

    const city = req.user.managedDistrict || req.user.city || '';
    const created = await InternalMessage.insertMany(
      targets.map((t) => ({
        senderId: req.user._id,
        recipientId: t._id,
        city,
        isBroadcast,
        body,
      }))
    );

    const roleLabel = req.user.role === 'district_manager' ? 'District Manager' : req.user.role === 'admin' ? 'Super Admin' : 'Professional';
    await Promise.all(
      targets.map((t) =>
        notify(t._id, {
          type: 'verification',
          title: `Message from ${req.user.name} (${roleLabel})`,
          body: body.slice(0, 140),
          link: '/messages',
        })
      )
    );

    res.status(201).json({ success: true, data: { sentCount: created.length } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const deleted = await InternalMessage.deleteOne({
      _id: req.params.id,
      $or: [{ senderId: req.user._id }, { recipientId: req.user._id }],
    });
    if (!deleted.deletedCount) throw new ApiError(404, 'Message not found');
    res.json({ success: true, data: { deletedId: req.params.id } });
  })
);

router.delete(
  '/',
  asyncHandler(async (req, res) => {
    const deleted = await InternalMessage.deleteMany({
      $or: [{ senderId: req.user._id }, { recipientId: req.user._id }],
    });
    res.json({ success: true, data: { deletedCount: deleted.deletedCount } });
  })
);

export default router;
