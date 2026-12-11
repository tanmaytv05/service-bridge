import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const inr = (paise = 0) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function ProfessionalHome() {
  const { t } = useLang();
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState({ openReqs: 0, activeBookings: 0, completedBookings: 0, netPaise: 0, pendingPaise: 0 });
  const [timing, setTiming] = useState({ enabled: true, startTime: '08:00', endTime: '21:00' });
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(true);

  const LABEL = {
    pending: t('statusPending'),
    under_review: t('statusUnderReview'),
    approved: t('statusApproved'),
    rejected: t('statusRejected'),
    suspended: t('statusSuspended'),
    removed: t('statusRemoved'),
  };

  async function load() {
    setLoading(true);
    try {
      const meRes = await api.get('/professionals/me');
      const p = meRes.data.data.profile;
      setProfile(p);
      if (p?.notificationTiming) {
        setTiming({
          enabled: p.notificationTiming.enabled !== false,
          startTime: p.notificationTiming.startTime || '08:00',
          endTime: p.notificationTiming.endTime || '21:00',
        });
      }
      const [payRes, bookRes, reqRes] = await Promise.all([
        api.get('/payouts/mine').catch(() => ({ data: { data: { summary: {} } } })),
        api.get('/bookings/mine').catch(() => ({ data: { data: { items: [] } } })),
        p?.status === 'approved' && p?.location
          ? api.get('/service-requests/eligible').catch(() => ({ data: { data: { items: [] } } }))
          : Promise.resolve({ data: { data: { items: [] } } }),
      ]);
      const summary = payRes.data.data.summary || {};
      const bookings = bookRes.data.data.items || [];
      const activeCount = bookings.filter((b) => ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(b.status)).length;
      const completedCount = bookings.filter((b) => b.status === 'COMPLETED').length;
      setStats({
        openReqs: (reqRes.data.data.items || []).length,
        activeBookings: activeCount,
        completedBookings: completedCount,
        netPaise: summary.netPaise || 0,
        pendingPaise: summary.pendingPaise || 0,
      });
    } catch (e) {
      setMsg({ type: 'error', text: errorText(e) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function setAvail(availability) {
    setMsg({ type: '', text: '' });
    try {
      await api.put('/professionals/availability', { availability });
      setProfile((prev) => (prev ? { ...prev, availability } : prev));
      setMsg({ type: 'ok', text: t('availabilityUpdated') });
    } catch (e) {
      setMsg({ type: 'error', text: errorText(e) });
    }
  }

  async function saveTiming(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const r = await api.put('/professionals/notification-timings', timing);
      setTiming(r.data.data.notificationTiming);
      setMsg({ type: 'ok', text: t('timingsSaved') });
    } catch (err) {
      setMsg({ type: 'error', text: errorText(err) });
    }
  }

  if (loading) return <main className="wrap"><p className="center">Loading…</p></main>;

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div>
          <span className="eyebrow">{t('proDashboard')}</span>
          <h1 style={{ margin: '4px 0 0' }}>{t('dashboard')}</h1>
        </div>
        <Link to="/profile" className="btn ghost">{t('manageProfileDocs')}</Link>
      </div>

      {msg.text && <p className={msg.type === 'error' ? 'error' : 'ok'} role="alert">{msg.text}</p>}

      {profile?.docChangeRequested && (
        <div className="card" style={{ borderLeft: '4px solid #dc2626', marginBottom: 16 }}>
          <strong>{t('docChangeRequestedBanner')}</strong>
          <p style={{ margin: '4px 0 8px' }}>{profile.docChangeNote}</p>
          <Link to="/profile" className="btn" style={{ alignSelf: 'flex-start' }}>{t('manageProfileDocs')}</Link>
        </div>
      )}

      {!profile ? (
        <div className="card">
          <p>{t('profileNotCreated')}</p>
          <Link to="/profile" className="btn" style={{ alignSelf: 'flex-start' }}>{t('manageProfileDocs')}</Link>
        </div>
      ) : (
        <>
          {/* Availability Toggle */}
          <section className="card" style={{ marginBottom: 18 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0 }}>{t('availability')}</h2>
                <small style={{ color: 'var(--mut)' }}>{t('offlineVisibilityNote')}</small>
              </div>
              <span className="pill">
                {profile.availability === 'available' ? t('availAvailable') : profile.availability === 'busy' ? t('availBusy') : t('availOffline')}
              </span>
            </div>
            <div className="row" style={{ marginTop: 12, gap: 8 }}>
              {[
                ['available', t('availAvailable')],
                ['busy', t('availBusy')],
                ['offline', t('availOffline')],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={profile.availability === val ? 'btn' : 'btn ghost'}
                  onClick={() => setAvail(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Important Quick Stats */}
          <section className="grid" style={{ marginBottom: 18 }}>
            <div className="card">
              <small>{t('applicationStatus')}</small>
              <strong style={{ fontSize: 20, marginTop: 4 }}>{LABEL[profile.status] || profile.status}</strong>
              <small style={{ marginTop: 6 }}><Link to="/profile">{t('manageProfileDocs')}</Link></small>
            </div>
            <div className="card">
              <small>{t('openRequestsCount')}</small>
              <strong style={{ fontSize: 24, marginTop: 4 }}>{stats.openReqs}</strong>
              <small style={{ marginTop: 6 }}><Link to="/professional/requests">{t('browseRequests')}</Link></small>
            </div>
            <div className="card">
              <small>{t('activeBookingsCount')}</small>
              <strong style={{ fontSize: 24, marginTop: 4 }}>{stats.activeBookings}</strong>
              <small style={{ marginTop: 6 }}><Link to="/bookings">{t('viewBookings')}</Link> ({stats.completedBookings} {t('stCompleted')})</small>
            </div>
            <div className="card">
              <small>{t('totalEarnedNet')}</small>
              <strong style={{ fontSize: 24, marginTop: 4 }}>{inr(stats.netPaise)}</strong>
              <small style={{ marginTop: 6 }}>{t('awaitingPayout')}: {inr(stats.pendingPaise)} · <Link to="/professional/earnings">{t('earnings')}</Link></small>
            </div>
            <div className="card">
              <small>{t('reviews')}</small>
              <strong style={{ fontSize: 24, marginTop: 4 }}>{profile.ratingCount ? `${profile.ratingAvg} ★` : '–'}</strong>
              <small style={{ marginTop: 6 }}>{t('reviewsCount').replace('{n}', profile.ratingCount || 0)} · <Link to="/professional/reviews">{t('reviews')}</Link></small>
            </div>
          </section>

          {/* Notification Timings */}
          <section className="card">
            <h2 style={{ margin: '0 0 6px' }}>{t('notificationTimings')}</h2>
            <small style={{ color: 'var(--mut)', display: 'block', marginBottom: 12 }}>{t('notificationTimingsDesc')}</small>
            <form onSubmit={saveTiming} style={{ display: 'grid', gap: 12 }}>
              <label className="checks">
                <input type="checkbox" checked={timing.enabled} onChange={(e) => setTiming({ ...timing, enabled: e.target.checked })} />
                {t('enableScheduledReminders')}
              </label>
              <div className="row">
                <label style={{ flex: 1, minWidth: 160 }}>
                  {t('notifyStartTime')}
                  <input type="time" value={timing.startTime} onChange={(e) => setTiming({ ...timing, startTime: e.target.value })} required />
                </label>
                <label style={{ flex: 1, minWidth: 160 }}>
                  {t('notifyEndTime')}
                  <input type="time" value={timing.endTime} onChange={(e) => setTiming({ ...timing, endTime: e.target.value })} required />
                </label>
              </div>
              <button className="btn ghost" style={{ alignSelf: 'flex-start' }}>{t('saveTimings')}</button>
            </form>
          </section>
        </>
      )}
    </main>
  );
}
