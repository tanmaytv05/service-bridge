import { Router } from 'express';
import { protect, authorize } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { User } from '../users/user.model.js';
import { Professional } from '../professionals/professional.model.js';
import { Booking } from '../bookings/booking.model.js';
import { ServiceRequest } from '../serviceRequests/serviceRequest.model.js';
import { Payment } from '../payments/payment.model.js';
import { Complaint } from '../complaints/complaint.model.js';
import { Review } from '../reviews/review.model.js';

const router = Router();
router.use(protect, authorize('admin'));
const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));

router.get('/', asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const [customers, pros, bookings, requests, pay, complaints, rating, daily, cats] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    Professional.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ServiceRequest.countDocuments(),
    Payment.aggregate([{ $match: { status: 'PAID' } }, { $group: { _id: null, n: { $sum: 1 }, gross: { $sum: '$amountPaise' }, commission: { $sum: '$commissionPaise' } } }]),
    Complaint.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]),
    Booking.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    ServiceRequest.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 5 }]),
  ]);
  res.json({ success: true, data: {
    customers, requests, professionals: toMap(pros), bookings: toMap(bookings), complaints: toMap(complaints),
    revenue: { paidCount: pay[0]?.n || 0, grossPaise: pay[0]?.gross || 0, commissionPaise: pay[0]?.commission || 0 },
    rating: { avg: rating[0] ? Math.round(rating[0].avg * 10) / 10 : 0, count: rating[0]?.n || 0 },
    daily: daily.map((d) => ({ date: d._id, n: d.n })), topCategories: cats.map((c) => ({ category: c._id, n: c.n })),
  } });
}));

router.get('/details', asyncHandler(async (req, res) => {
  const metric = String(req.query.metric || '');
  if (metric === 'customers') {
    const items = await User.find({ role: 'customer' }).sort({ createdAt: -1 }).limit(100)
      .select('name email phone city status createdAt');
    return res.json({ success: true, data: { metric, items } });
  }
  if (['professionals', 'under_review', 'approved'].includes(metric)) {
    const filter = metric === 'professionals' ? {} : { status: metric };
    const items = await Professional.find(filter).sort({ createdAt: -1 }).limit(100)
      .populate('userId', 'name email phone status')
      .select('city categories experienceYears availability status createdAt');
    return res.json({ success: true, data: { metric, items } });
  }
  if (metric === 'requests') {
    const items = await ServiceRequest.find().sort({ createdAt: -1 }).limit(50)
      .populate('customerId', 'name phone')
      .select('category description address preferredDate preferredTime status urgency createdAt');
    return res.json({ success: true, data: { metric, items } });
  }
  if (['bookings', 'active', 'completed', 'cancelled'].includes(metric)) {
    const statusMap = {
      active: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'],
      completed: ['COMPLETED'],
      cancelled: ['CANCELLED'],
    };
    const filter = statusMap[metric] ? { status: { $in: statusMap[metric] } } : {};
    const items = await Booking.find(filter).sort({ createdAt: -1 }).limit(50)
      .populate('customerId', 'name')
      .populate({ path: 'professionalId', select: 'city userId', populate: { path: 'userId', select: 'name' } })
      .populate('requestId', 'category preferredDate preferredTime')
      .select('status paymentStatus amountPaise slotKey createdAt');
    return res.json({ success: true, data: { metric, items } });
  }
  if (metric === 'reviews') {
    const items = await Review.find().sort({ createdAt: -1 }).limit(50)
      .populate('customerId', 'name')
      .populate({ path: 'professionalId', select: 'userId', populate: { path: 'userId', select: 'name' } })
      .select('rating comment createdAt');
    return res.json({ success: true, data: { metric, items } });
  }
  return res.status(400).json({ success: false, message: 'Unknown analytics metric' });
}));

export default router;
