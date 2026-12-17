import { ServiceRequest } from './serviceRequest.model.js';
import { Quotation } from '../quotations/quotation.model.js';
import { User } from '../users/user.model.js';
import { notify } from '../notifications/notify.js';
import { haversineKm } from '../../utils/geo.js';

const NORMAL_ESCALATION_MS = 2 * 60 * 60 * 1000;
const URGENT_ESCALATION_MS = 30 * 60 * 1000;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

const SERVICE_CITIES = [
  { name: 'Shivamogga', lat: 13.9299, lng: 75.5681 },
  { name: 'Davangere', lat: 14.4644, lng: 75.9218 },
  { name: 'Hubli', lat: 15.3647, lng: 75.1240 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
];

function resolveCity(req) {
  if (req.city) return req.city;
  const coords = req.location?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return '';
  let best = '';
  let bestDist = Infinity;
  for (const c of SERVICE_CITIES) {
    const d = haversineKm(coords, [c.lng, c.lat]);
    if (d < bestDist) {
      bestDist = d;
      best = c.name;
    }
  }
  return best;
}

/**
 * Alerts the city's District Manager (or Super Admin fallback) if an open
 * request receives 0 quotations within 2 hours (30 min for urgent/emergency).
 */
export async function runRequestEscalations(now = new Date()) {
  const cutoff = new Date(now.getTime() - URGENT_ESCALATION_MS);
  const openReqs = await ServiceRequest.find({
    status: 'open',
    managerEscalatedAt: null,
    createdAt: { $lte: cutoff },
  }).populate('customerId', 'name phone');

  let escalated = 0;

  for (const r of openReqs) {
    const thresholdMs = r.urgency === 'normal' ? NORMAL_ESCALATION_MS : URGENT_ESCALATION_MS;
    if (now.getTime() - r.createdAt.getTime() < thresholdMs) continue;

    const hasQuote = await Quotation.exists({ requestId: r._id });
    if (hasQuote) continue;

    const claimed = await ServiceRequest.findOneAndUpdate(
      { _id: r._id, status: 'open', managerEscalatedAt: null },
      { $set: { managerEscalatedAt: now } }
    );
    if (!claimed) continue;

    const city = resolveCity(r);
    let recipients = city
      ? await User.find({
          role: 'district_manager',
          status: 'active',
          managedDistrict: new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        }).select('_id')
      : [];

    if (recipients.length === 0) {
      recipients = await User.find({ role: 'admin', status: 'active' }).select('_id');
    }

    const waitLabel = r.urgency === 'normal' ? '2 hours' : '30 minutes';
    const custInfo = r.customerId ? `${r.customerId.name} (${r.customerId.phone || '—'})` : 'Customer';
    await Promise.all(
      recipients.map((u) =>
        notify(u._id, {
          type: 'request_escalation',
          title: `Unanswered request in ${city || 'your area'} (>${waitLabel})`,
          body: `${r.category} request has 0 quotations after ${waitLabel}. ${custInfo} · ${r.address}. Assign an office or local technician.`,
          link: '/admin/map',
        })
      )
    );
    escalated += 1;
  }

  return escalated;
}

export function startRequestEscalationScheduler() {
  const runSafe = () => {
    runRequestEscalations().catch((err) => {
      console.error('Request escalation check failed:', err.message);
    });
  };
  runSafe();
  const timer = setInterval(runSafe, CHECK_INTERVAL_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}
