import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const inr = (p) => `₹${(p / 100).toFixed(2)}`;
const sum = (o = {}) => Object.values(o).reduce((a, b) => a + b, 0);

export default function AdminAnalytics() {
  const nav = useNavigate();
  const { t, tCat } = useLang();
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const [detailTitle, setDetailTitle] = useState('');
  const [detailMetric, setDetailMetric] = useState('');
  const [detailItems, setDetailItems] = useState([]);
  const [detailBusy, setDetailBusy] = useState(false);

  useEffect(() => { api.get('/admin/analytics').then((r) => setD(r.data.data)).catch((e) => setMsg(errorText(e))); }, []);

  const openDetail = async (metric, title) => {
    setDetailTitle(title);
    setDetailMetric(metric);
    setDetailBusy(true);
    try {
      const r = await api.get('/admin/analytics/details', { params: { metric } });
      setDetailItems(r.data.data.items || []);
    } catch (e) {
      setMsg(errorText(e));
      setDetailItems([]);
    } finally {
      setDetailBusy(false);
    }
  };

  if (!d) return <main className="wrap">{msg ? <p className="error">{msg}</p> : <p>{t('loading')}</p>}</main>;
  const max = Math.max(1, ...d.daily.map((x) => x.n));
  const cards = [
    { l: t('roleCustomer'), v: d.customers, to: '/admin/dashboard?tab=customers' },
    { l: t('professionals'), v: sum(d.professionals), to: '/admin/dashboard?tab=professionals&status=approved' },
    { l: t('statusUnderReview'), v: d.professionals.under_review || 0, to: '/admin/dashboard?tab=professionals&status=under_review' },
    { l: t('statusApproved'), v: d.professionals.approved || 0, to: '/admin/dashboard?tab=professionals&status=approved' },
    { l: t('requests'), v: d.requests, metric: 'requests' },
    { l: t('bookings'), v: sum(d.bookings), metric: 'bookings' },
    { l: t('activeBookings'), v: (d.bookings.CONFIRMED || 0) + (d.bookings.IN_PROGRESS || 0) + (d.bookings.COMPLETION_PENDING || 0), metric: 'active' },
    { l: t('stCompleted'), v: d.bookings.COMPLETED || 0, metric: 'completed' },
    { l: t('stCancelled'), v: d.bookings.CANCELLED || 0, metric: 'cancelled' },
    { l: t('paidTransactions'), v: d.revenue.paidCount, to: '/admin/payments' },
    { l: t('grossCollected'), v: inr(d.revenue.grossPaise), to: '/admin/payments' },
    { l: t('platformCommission'), v: inr(d.revenue.commissionPaise), to: '/admin/payments' },
    { l: t('openComplaints'), v: (d.complaints.OPEN || 0) + (d.complaints.UNDER_INVESTIGATION || 0), to: '/admin/complaints' },
    { l: t('averageRating'), v: d.rating.count ? `${d.rating.avg} (${d.rating.count})` : '–', metric: 'reviews' },
  ];

  return (
    <main className="wrap">
      <Link to="/admin/dashboard">{t('backToVerification')}</Link>
      <h1>{t('analytics')}</h1>
      <div className="grid">
        {cards.map((c) => {
          const active = c.metric && detailMetric === c.metric;
          return (
            <button
              key={c.l}
              type="button"
              className="card"
              onClick={() => (c.to ? nav(c.to) : openDetail(c.metric, c.l))}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: active ? 'var(--g)' : undefined,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <div className="row" style={{ justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                <small>{c.l}</small>
                <small style={{ color: 'var(--g)', fontWeight: 700 }}>{c.to ? t('openArrow') : t('viewDown')}</small>
              </div>
              <strong style={{ fontSize: 22 }}>{c.v}</strong>
            </button>
          );
        })}
      </div>

      {detailTitle && (
        <section style={{ marginTop: 20 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>{detailTitle} ({detailItems.length})</h2>
            <button type="button" className="btn ghost" onClick={() => { setDetailTitle(''); setDetailMetric(''); setDetailItems([]); }}>Close</button>
          </div>
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            {detailBusy && <p style={{ margin: 0 }}>Loading details…</p>}
            {!detailBusy && detailItems.length === 0 && <p style={{ margin: 0, color: 'var(--mut)' }}>No records found.</p>}
            {!detailBusy && detailItems.map((item) => (
              <div key={item._id} className="item" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                {detailMetric === 'requests' && (
                  <>
                    <div>
                      <strong>{tCat(item.category, item.category)}</strong> · <small>{item.customerId?.name || 'Customer'}</small>
                      <small style={{ display: 'block', color: 'var(--mut)' }}>{item.description}</small>
                      <small style={{ display: 'block', color: 'var(--mut)' }}>{item.preferredDate} {item.preferredTime} · {item.address}</small>
                    </div>
                    <span className="pill">{item.status}</span>
                  </>
                )}
                {['bookings', 'active', 'completed', 'cancelled'].includes(detailMetric) && (
                  <>
                    <div>
                      <strong>{tCat(item.requestId?.category, item.requestId?.category || 'Service')}</strong> · <strong>{inr(item.amountPaise || 0)}</strong>
                      <small style={{ display: 'block', color: 'var(--mut)' }}>
                        Customer: {item.customerId?.name || '—'} · Pro: {item.professionalId?.userId?.name || '—'} ({item.professionalId?.city || '—'})
                      </small>
                      <small style={{ display: 'block', color: 'var(--mut)' }}>Slot: {item.slotKey} · Payment: {item.paymentStatus}</small>
                    </div>
                    <span className="pill">{item.status}</span>
                  </>
                )}
                {detailMetric === 'reviews' && (
                  <>
                    <div>
                      <strong>{'★'.repeat(item.rating)} ({item.rating}/5)</strong> · <small>{item.customerId?.name || 'Customer'} → {item.professionalId?.userId?.name || 'Professional'}</small>
                      {item.comment && <small style={{ display: 'block', color: 'var(--mut)' }}>{item.comment}</small>}
                    </div>
                    <small style={{ color: 'var(--mut)' }}>{new Date(item.createdAt).toLocaleDateString()}</small>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <h2>{t('bookingsLast14Days')}</h2>
      <div className="card">
        {d.daily.length === 0 && <p>{t('noBookingsPeriod')}</p>}
        {d.daily.map((x) => (
          <div key={x.date} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 30px', gap: 8, alignItems: 'center' }}>
            <small>{x.date}</small><div style={{ background: 'var(--g)', height: 14, borderRadius: 7, width: `${(x.n / max) * 100}%` }} /><span>{x.n}</span>
          </div>
        ))}
      </div>
      <h2>{t('mostRequestedServices')}</h2>
      <div className="card">{d.topCategories.length === 0 ? <p>{t('noRequestsYet')}</p> : d.topCategories.map((c) => <div key={c.category} className="row" style={{ justifyContent: 'space-between' }}><span>{tCat(c.category, c.category)}</span><strong>{c.n}</strong></div>)}</div>
    </main>
  );
}
