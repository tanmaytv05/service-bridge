import { Booking } from './booking.model.js';
import { notify } from '../notifications/notify.js';

const HOUR_MS = 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Parses a booking slotKey ("YYYY-MM-DDTHH:MM") in IST (+05:30).
 */
function parseSlotIst(slotKey) {
  if (!slotKey || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(slotKey)) return null;
  const d = new Date(`${slotKey}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isWithinIstWindow(now, timing) {
  if (!timing) return true;
  if (timing.enabled === false) return false;
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const hhmm = ist.toISOString().slice(11, 16);
  const start = timing.startTime || '08:00';
  const end = timing.endTime || '21:00';
  if (start <= end) return hhmm >= start && hhmm <= end;
  return hhmm >= start || hhmm <= end;
}

/**
 * Scans confirmed bookings and sends 24h and 2h upcoming-service reminders
 * to the assigned professional without duplicating alerts.
 */
export async function runBookingReminders(now = new Date()) {
  const bookings = await Booking.find({
    status: 'CONFIRMED',
    $or: [{ reminder24hSentAt: null }, { reminder2hSentAt: null }],
  })
    .populate('requestId', 'category address preferredDate preferredTime')
    .populate('professionalId', 'userId notificationTiming');

  let sentCount = 0;

  for (const b of bookings) {
    const slotDate = parseSlotIst(b.slotKey);
    const proUserId = b.professionalId?.userId;
    if (!slotDate || !proUserId) continue;

    const diffMs = slotDate.getTime() - now.getTime();
    if (diffMs <= 0) continue;

    const category = b.requestId?.category || 'service';
    const date = b.requestId?.preferredDate || b.slotKey.slice(0, 10);
    const time = b.requestId?.preferredTime || b.slotKey.slice(11, 16);
    const address = b.requestId?.address ? ` · ${b.requestId.address}` : '';

    if (diffMs <= 2 * HOUR_MS && !b.reminder2hSentAt) {
      const claimed = await Booking.findOneAndUpdate(
        { _id: b._id, status: 'CONFIRMED', reminder2hSentAt: null },
        {
          $set: {
            reminder2hSentAt: now,
            ...(b.reminder24hSentAt ? {} : { reminder24hSentAt: now }),
          },
        }
      );
      if (claimed) {
        await notify(proUserId, {
          type: 'booking',
          title: 'Upcoming service in ~2 hours',
          body: `Reminder: ${category} booking today at ${time}${address}`,
          link: '/bookings',
        });
        sentCount += 1;
      }
    } else if (diffMs <= 24 * HOUR_MS && diffMs > 2 * HOUR_MS && !b.reminder24hSentAt) {
      if (!isWithinIstWindow(now, b.professionalId?.notificationTiming)) continue;
      const claimed = await Booking.findOneAndUpdate(
        { _id: b._id, status: 'CONFIRMED', reminder24hSentAt: null },
        { $set: { reminder24hSentAt: now } }
      );
      if (claimed) {
        await notify(proUserId, {
          type: 'booking',
          title: 'Upcoming service reminder',
          body: `Reminder: ${category} booking on ${date} at ${time}${address}`,
          link: '/bookings',
        });
        sentCount += 1;
      }
    }
  }

  return sentCount;
}

/**
 * Starts the periodic background reminder check on server boot.
 */
export function startBookingReminderScheduler() {
  const tick = () => {
    runBookingReminders().catch((err) => {
      console.error('Booking reminder check failed:', err.message);
    });
  };
  const initialTimer = setTimeout(tick, 10 * 1000);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  const intervalTimer = setInterval(tick, CHECK_INTERVAL_MS);
  if (typeof intervalTimer.unref === 'function') intervalTimer.unref();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(intervalTimer);
  };
}
