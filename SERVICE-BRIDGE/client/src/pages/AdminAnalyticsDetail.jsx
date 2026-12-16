import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

export default function AdminAnalyticsDetail() {
  const { metric } = useParams();
  const { t, tCat } = useLang();
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');

  const TITLE_MAP = {
    customers: t('customersDirectory'),
    professionals: t('professionalsLabel'),
    under_review: t('statusUnderReview'),
    approved: t('statusApproved'),
    requests: t('requests'),
    bookings: t('bookings'),
    active: t('activeBookings'),
    completed: t('stCompleted'),
    cancelled: t('stCancelled'),
    reviews: t('averageRating'),
  };

  useEffect(() => {
    setItems(null);
    setMsg('');
    api.get('/admin/analytics/details', { params: { metric } })
      .then((r) => setItems(r.data.data.items || []))
      .catch((e) => setMsg(errorText(e)));
  }, [metric]);

  const title = TITLE_MAP[metric] || t('analytics');
  const isProMetric = ['professionals', 'under_review', 'approved'].includes(metric);

  return (
    <main className="wrap">
      <Link to="/admin/analytics">{t('backToVerification')}</Link>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 14px' }}>
        <h1 style={{ margin: 0 }}>{title}</h1>
        {items && <span className="pill">{items.length}</span>}
      </div>

      {msg && <p className="error" role="alert">{msg}</p>}
      {items === null && !msg && <p>{t('loading')}</p>}
      {items !== null && items.length === 0 && (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--mut)' }}>{t('nothingYet')}</p>
        </div>
      )}

      {items && items.length > 0 && (
        <div style={{ display: 'grid', gap: 10 }}>
          {metric === 'customers' && items.map((c) => (
            <div key={c._id} className="item" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <strong>{c.name || t('unnamedCustomer')}</strong>
                <small style={{ color: 'var(--mut)' }}>
                  {c.city || '—'} · {c.phone || '—'} · {c.email || '—'}
                </small>
              </div>
              <span className="pill">{c.status || 'active'}</span>
            </div>
          ))}

          {isProMetric && items.map((p) => (
            <Link
              key={p._id}
              to={`/admin/professionals/${p._id}`}
              className="item"
              style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, color: 'inherit', textDecoration: 'none', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <strong>{p.userId?.name || t('unnamedAccount')}</strong>
                <small style={{ color: 'var(--mut)' }}>
                  {(p.categories || []).map((c) => tCat(c, c)).join(', ')} · {p.city || '—'} · {p.userId?.phone || '—'}
                </small>
              </div>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <span className={`badge ${p.status}`}>{p.status.replace('_', ' ')}</span>
                <span style={{ color: 'var(--g)', fontWeight: 700 }}>{t('openArrow')}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
