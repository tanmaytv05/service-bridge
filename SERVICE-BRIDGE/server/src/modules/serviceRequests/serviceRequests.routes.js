import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { haversineKm } from '../../utils/geo.js';
import { ServiceRequest } from './serviceRequest.model.js';
import { ServiceCategory } from '../categories/category.model.js';
import { Professional } from '../professionals/professional.model.js';
import { Quotation } from '../quotations/quotation.model.js';
import { notify } from '../notifications/notify.js';

const SERVICE_CITIES = [
  { name: 'Shivamogga', lat: 13.9299, lng: 75.5681 },
  { name: 'Davangere', lat: 14.4644, lng: 75.9218 },
  { name: 'Hubli', lat: 15.3647, lng: 75.1240 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
];
const SERVICE_CITY_RADIUS_KM = 30;
const findServiceCity = (lat, lng) => {
  let best = null;
  let bestDist = Infinity;
  for (const c of SERVICE_CITIES) {
    const d = haversineKm([lng, lat], [c.lng, c.lat]);
    if (d <= SERVICE_CITY_RADIUS_KM && d < bestDist) {
      bestDist = d;
      best = c.name;
    }
  }
  return best;
};

const istDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const istTime = () => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date());

const createSchema = z.object({
  category: z.string().trim().min(1),
  description: z.string().trim().min(10, 'Describe the problem in at least 10 characters').max(1000),
  address: z.string().trim().min(5).max(300),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => d >= istDate(), 'Date cannot be in the past'),
  preferredTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'),
  urgency: z.enum(['normal', 'urgent', 'emergency']).default('normal'),
  instructions: z.string().trim().max(500).optional(),
  photoData: z.string().max(350000).refine((v) => !v || /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v), 'Upload a valid PNG, JPEG, or WebP photo').optional().default(''),
}).superRefine((val, ctx) => {
  if (val.preferredDate === istDate() && val.preferredTime < istTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['preferredTime'],
      message: 'Time cannot be in the past for today. Select present or upcoming time.',
    });
  }
});

const router = Router();
router.use(protect);

router.post('/', authorize('customer'), validate(createSchema), asyncHandler(async (req, res) => {
  const { lat, lng, ...rest } = req.body;
  if (!(await ServiceCategory.exists({ slug: rest.category, isActive: true }))) throw new ApiError(400, 'Invalid category');
  const matchedCity = findServiceCity(lat, lng);
  if (!matchedCity) {
    throw new ApiError(400, 'ServiceBridge is not yet available in your area. Currently, we only operate in Shivamogga, Davangere, Hubli, and Bengaluru.');
  }
  const item = await ServiceRequest.create({ ...rest, city: matchedCity, customerId: req.user._id, location: { type: 'Point', coordinates: [lng, lat] } });

  // Notify approved, non-offline professionals within 15 km immediately (in-app + Web Push)
  try {
    const nearbyPros = await Professional.find({
      status: 'approved',
      availability: { $ne: 'offline' },
      categories: rest.category,
      location: {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: 15000,
        },
      },
    })
      .select('userId location')
      .limit(50);

    const urgencyTag = rest.urgency !== 'normal' ? `[${rest.urgency.toUpperCase()}] ` : '';
    await Promise.all(
      nearbyPros.map((pro) => {
        const distKm = pro.location?.coordinates ? haversineKm(pro.location.coordinates, [lng, lat]) : null;
        const distText = distKm != null ? `${distKm} km away · ` : '';
        return notify(pro.userId, {
          type: 'request',
          title: `${urgencyTag}New ${rest.category} request nearby`,
          body: `${distText}${rest.preferredDate} ${rest.preferredTime} · Tap to send your quotation.`,
          link: '/professional/requests',
        });
      })
    );
  } catch (err) {
    console.error('Nearby pro notification failed:', err.message);
  }

  res.status(201).json({ success: true, data: { item } });
}));

router.get('/mine', authorize('customer'), asyncHandler(async (req, res) => {
  const items = await ServiceRequest.find({ customerId: req.user._id }).sort({ createdAt: -1 }).limit(50);
  const counts = await Quotation.aggregate([{ $match: { requestId: { $in: items.map((i) => i._id) } } }, { $group: { _id: '$requestId', n: { $sum: 1 } } }]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({ success: true, data: { items: items.map((i) => ({ ...i.toObject(), quotationCount: map[String(i._id)] || 0 })) } });
}));

router.get('/eligible', authorize('professional'), asyncHandler(async (req, res) => {
  const pro = await Professional.findOne({ userId: req.user._id });
  if (!pro || pro.status !== 'approved') throw new ApiError(403, 'Only approved professionals can view requests');
  if (!pro.location) throw new ApiError(400, 'Set your service location first');
  const origin = pro.location.coordinates;
  const reqs = await ServiceRequest.find({
    status: 'open', category: { $in: pro.categories },
    location: { $nearSphere: { $geometry: { type: 'Point', coordinates: origin }, $maxDistance: 15000 } },
  }).limit(30);
  const mine = await Quotation.find({ professionalId: pro._id, requestId: { $in: reqs.map((r) => r._id) } });
  const byReq = Object.fromEntries(mine.map((q) => [String(q.requestId), q]));
  // Customer address and exact coordinates are NOT shared until a booking is confirmed
  const items = reqs.map((r) => ({
    id: r._id, category: r.category, description: r.description, preferredDate: r.preferredDate, preferredTime: r.preferredTime,
    urgency: r.urgency, photoData: r.photoData || '', distanceKm: haversineKm(origin, r.location.coordinates), myQuotation: byReq[String(r._id)] || null,
  }));
  res.json({ success: true, data: { items } });
}));

router.get('/:id', authorize('customer'), asyncHandler(async (req, res) => {
  const item = await ServiceRequest.findOne({ _id: req.params.id, customerId: req.user._id });
  if (!item) throw new ApiError(404, 'Request not found');
  const quotes = await Quotation.find({ requestId: item._id }).sort({ price: 1 })
    .populate({ path: 'professionalId', select: 'experienceYears availability ratingAvg ratingCount userId', populate: { path: 'userId', select: 'name' } });
  const quotations = quotes.map((q) => ({
    id: q._id, price: q.price, etaMinutes: q.etaMinutes, message: q.message, status: q.status,
    professional: { name: q.professionalId?.userId?.name, experienceYears: q.professionalId?.experienceYears, availability: q.professionalId?.availability, ratingAvg: q.professionalId?.ratingAvg || 0, ratingCount: q.professionalId?.ratingCount || 0 },
  }));
  res.json({ success: true, data: { item, quotations } });
}));

router.post('/:id/cancel', authorize('customer'), asyncHandler(async (req, res) => {
  const item = await ServiceRequest.findOneAndUpdate({ _id: req.params.id, customerId: req.user._id, status: 'open' }, { status: 'cancelled' }, { returnDocument: 'after' });
  if (!item) throw new ApiError(409, 'Only open requests can be cancelled');
  await Quotation.updateMany({ requestId: item._id, status: 'submitted' }, { status: 'rejected' });
  res.json({ success: true, data: { item } });
}));

export default router;
