import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { ServiceCategory } from './category.model.js';
import { ServiceItem } from './serviceItem.model.js';
import { ensureDefaultServiceItems } from './defaultServiceItems.js';
import { Professional } from '../professionals/professional.model.js';
import { Booking } from '../bookings/booking.model.js';
import { ServiceRequest } from '../serviceRequests/serviceRequest.model.js';
import { AuditLog } from '../admin/auditLog.model.js';

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const createSchema = z.object({ name: z.string().trim().min(2).max(60) });
const updateSchema = z.object({ name: z.string().trim().min(2).max(60).optional(), isActive: z.boolean().optional(), commissionPercent: z.coerce.number().min(0).max(50).optional() });
const validImage = (v) => !v || /^https?:\/\/.+$/i.test(v) || /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v);
const itemCreateSchema = z.object({
  categorySlug: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(80),
  price: z.coerce.number().int('Whole rupees only').min(1).max(1000000),
  etaLabel: z.string().trim().max(30).optional().default('45 mins'),
  imageData: z.string().max(350000).refine(validImage, 'Use a valid image URL or uploaded PNG/JPEG/WebP image').optional().default(''),
  isActive: z.boolean().optional().default(true),
});
const itemUpdateSchema = z.object({
  categorySlug: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(2).max(80).optional(),
  price: z.coerce.number().int('Whole rupees only').min(1).max(1000000).optional(),
  etaLabel: z.string().trim().max(30).optional(),
  imageData: z.string().max(350000).refine(validImage, 'Use a valid image URL or uploaded PNG/JPEG/WebP image').optional(),
  isActive: z.boolean().optional(),
});

const router = Router();
router.use(protect);

// Admin-only service catalog items (prices, ETA & images)
router.get('/items', authorize('admin'), asyncHandler(async (req, res) => {
  await ensureDefaultServiceItems();
  const items = await ServiceItem.find().sort({ categorySlug: 1, createdAt: 1 });
  res.json({ success: true, data: { items } });
}));

const AC_SLUGS = ['ac-repair', 'ac-install-and-repair'];
async function resolveCategoryBySlug(slug) {
  const candidates = AC_SLUGS.includes(slug) ? AC_SLUGS : [slug];
  return ServiceCategory.findOne({ slug: { $in: candidates } });
}

router.post('/items', authorize('admin'), validate(itemCreateSchema), asyncHandler(async (req, res) => {
  const cat = await resolveCategoryBySlug(req.body.categorySlug);
  if (!cat) throw new ApiError(400, 'Selected service category does not exist');
  const item = await ServiceItem.create({ ...req.body, categorySlug: cat.slug });
  await AuditLog.create({ adminId: req.user._id, action: 'service_item_create', targetType: 'ServiceItem', targetId: item._id });
  res.status(201).json({ success: true, data: { item } });
}));

router.patch('/items/:itemId', authorize('admin'), validate(itemUpdateSchema), asyncHandler(async (req, res) => {
  const update = { ...req.body };
  if (update.categorySlug) {
    const cat = await resolveCategoryBySlug(update.categorySlug);
    if (!cat) throw new ApiError(400, 'Selected service category does not exist');
    update.categorySlug = cat.slug;
  }
  const item = await ServiceItem.findByIdAndUpdate(req.params.itemId, update, { returnDocument: 'after', runValidators: true });
  if (!item) throw new ApiError(404, 'Service item not found');
  await AuditLog.create({ adminId: req.user._id, action: 'service_item_update', targetType: 'ServiceItem', targetId: item._id });
  res.json({ success: true, data: { item } });
}));

router.delete('/items/:itemId', authorize('admin'), asyncHandler(async (req, res) => {
  const item = await ServiceItem.findByIdAndDelete(req.params.itemId);
  if (!item) throw new ApiError(404, 'Service item not found');
  await AuditLog.create({ adminId: req.user._id, action: 'service_item_delete', targetType: 'ServiceItem', targetId: item._id });
  res.json({ success: true });
}));

// Authenticated service overview: category info + approved professionals for all signed-in users; analytics for admin only
router.get('/:slug/overview', asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const isAll = slug === 'all';
  const acSlugs = ['ac-repair', 'ac-install-and-repair'];
  const slugList = acSlugs.includes(slug) ? acSlugs : [slug];

  const category = isAll
    ? { name: 'All Services', slug: 'all', isActive: true }
    : await ServiceCategory.findOne({ slug: { $in: slugList }, isActive: true }).select('name slug');

  if (!category) throw new ApiError(404, 'Service category not found');

  await ensureDefaultServiceItems();
  const services = await ServiceItem.find({ ...(isAll ? {} : { categorySlug: { $in: slugList } }), isActive: true }).sort({ createdAt: 1 });

  const proFilter = isAll ? { status: 'approved' } : { status: 'approved', categories: { $in: slugList } };
  const pros = await Professional.find(proFilter)
    .sort({ ratingAvg: -1, experienceYears: -1 })
    .limit(50)
    .populate('userId', 'name')
    .select('categories skills experienceYears bio city availability ratingAvg ratingCount userId');

  const professionals = pros.map((p) => ({
    id: p._id,
    name: p.userId?.name || 'Verified Professional',
    city: p.city,
    categories: p.categories,
    skills: p.skills,
    experienceYears: p.experienceYears,
    bio: p.bio,
    availability: p.availability,
    ratingAvg: p.ratingAvg || 0,
    ratingCount: p.ratingCount || 0,
  }));

  let analytics = null;
  if (req.user.role === 'admin') {
    const reqIds = isAll
      ? null
      : (await ServiceRequest.find({ category: { $in: slugList } }).select('_id')).map((r) => r._id);
    const completedJobs = isAll
      ? await Booking.countDocuments({ status: 'COMPLETED' })
      : (reqIds.length ? await Booking.countDocuments({ status: 'COMPLETED', requestId: { $in: reqIds } }) : 0);

    const totalProfessionals = pros.length;
    const availableProfessionals = pros.filter((p) => p.availability === 'available').length;
    const totalReviews = pros.reduce((sum, p) => sum + (p.ratingCount || 0), 0);
    const ratedPros = pros.filter((p) => (p.ratingCount || 0) > 0);
    const avgRating = ratedPros.length
      ? Math.round((ratedPros.reduce((sum, p) => sum + p.ratingAvg, 0) / ratedPros.length) * 10) / 10
      : 0;
    const avgExperienceYears = totalProfessionals
      ? Math.round((pros.reduce((sum, p) => sum + (p.experienceYears || 0), 0) / totalProfessionals) * 10) / 10
      : 0;

    analytics = {
      totalProfessionals,
      availableProfessionals,
      completedJobs,
      avgRating,
      totalReviews,
      avgExperienceYears,
    };
  }

  res.json({
    success: true,
    data: {
      service: { name: category.name, slug: category.slug },
      services,
      analytics,
      professionals,
    },
  });
}));

router.get('/', asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' && req.query.all === '1' ? {} : { isActive: true };
  res.json({ success: true, data: { items: await ServiceCategory.find(filter).sort({ name: 1 }) } });
}));

router.post('/', authorize('admin'), validate(createSchema), asyncHandler(async (req, res) => {
  const item = await ServiceCategory.create({ name: req.body.name, slug: slugify(req.body.name) });
  await AuditLog.create({ adminId: req.user._id, action: 'category_create', targetType: 'ServiceCategory', targetId: item._id });
  res.status(201).json({ success: true, data: { item } });
}));

router.patch('/:id', authorize('admin'), validate(updateSchema), asyncHandler(async (req, res) => {
  const item = await ServiceCategory.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Category not found');
  if (req.body.name) item.name = req.body.name; // slug stays stable
  if (typeof req.body.isActive === 'boolean') item.isActive = req.body.isActive;
  if (typeof req.body.commissionPercent === 'number') item.commissionPercent = req.body.commissionPercent;
  await item.save();
  await AuditLog.create({ adminId: req.user._id, action: 'category_update', targetType: 'ServiceCategory', targetId: item._id });
  res.json({ success: true, data: { item } });
}));

export default router;
