import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { showAlertPopup } from '../utils/otpPopup.js';
import '../phase2.css';

export default function AdminSos() {
  const { user } = useAuth();
  const { t, tCat } = useLang();
  const isSuperAdmin = user?.role === 'admin';
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('active');
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [msg, setMsg] = useState('');

  const toggleExpanded = (id) => setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const load = () => {
    api.get('/admin/sos')
      .then((r) => setItems(r.data.data.items || []))
      .catch((e) => setMsg(errorText(e)));
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  const resolveSos = async (bookingId) => {
    setMsg('');
    setBusyId(bookingId);
    try {
      await api.patch(`/admin/sos/${bookingId}/resolve`, { note: notes[bookingId] || '' });
      showAlertPopup(t('sosMarkedResolved'), t('resolved'));
      load();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusyId('');
    }
  };

  const activeItems = (items || []).filter((b) => !b.sosResolvedAt);
  const resolvedItems = (items || []).filter((b) => Boolean(b.sosResolvedAt));
  const visible = filter === 'active' ? activeItems : filter === 'resolved' ? resolvedItems : (items || []);

  return (
    <main className="wrap">
      <Link to={isSuperAdmin ? '/admin/dashboard' : '/manager/dashboard'}>{t('backToVerification')}</Link>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 14px' }}>
        <div>
          <h1 style={{ margin: 0, color: '#912018' }}>{t('sosAlertsTitle')}</h1>
          <small style={{ color: 'var(--mut)' }}>
            {t('sosLiveSubtitle')}
          </small>
        </div>
        <button type="button" className="btn ghost" onClick={load}>{t('refreshPage')}</button>
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 14 }}>
        <button type="button" className={filter === 'active' ? 'btn' : 'btn ghost'} onClick={() => setFilter('active')}>
          {t('active')} ({activeItems.length})
        </button>
        <button type="button" className={filter === 'resolved' ? 'btn' : 'btn ghost'} onClick={() => setFilter('resolved')}>
          {t('resolved')} ({resolvedItems.length})
        </button>
        <button type="button" className={filter === 'all' ? 'btn' : 'btn ghost'} onClick={() => setFilter('all')}>
          {t('all')} ({(items || []).length})
        </button>
      </div>

      {msg && <p className="error" role="alert">{msg}</p>}
      {items === null && !msg && <p>{t('loadingSos')}</p>}
      {items !== null && visible.length === 0 && (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--mut)' }}>
            {t('noSosFound')}
          </p>
        </div>
      )}

      <div style={{ display: 'grid', gap: 14 }}>
        {visible.map((b) => {
          const alerts = [...(b.sosAlerts || [])].reverse();
          const latest = alerts[0] || {};
          const cust = b.customerId || {};
          const pro = b.professionalId || {};
          const proUser = pro.userId || {};
          const req = b.requestId || {};
          const gpsLat = latest.lat ?? req.location?.coordinates?.[1] ?? null;
          const gpsLng = latest.lng ?? req.location?.coordinates?.[0] ?? null;
          const proLive = b.proLiveLocation;
          const isResolved = Boolean(b.sosResolvedAt);
          const isExpanded = !isResolved || Boolean(expandedIds[b._id]);

          if (isResolved && !isExpanded) {
            return (
              <button
                key={b._id}
                type="button"
                className="item"
                onClick={() => toggleExpanded(b._id)}
                style={{
                  borderLeft: '5px solid var(--g)',
                  display: 'flex',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span className="pill" style={{ background: '#E6F4EE', color: '#165B43', fontWeight: 700 }}>
                    {t('resolved').toUpperCase()}
                  </span>
                  <strong>{tCat(req.category, req.category || 'Service')}</strong>
                  <small style={{ color: 'var(--mut)' }}>
                    {cust.name || '—'} → {proUser.name || '—'} · {pro.city || cust.city || '—'} · {new Date(b.sosResolvedAt).toLocaleString('en-IN')}
                  </small>
                </div>
                <span style={{ color: 'var(--g)', fontWeight: 700, fontSize: 13 }}>{t('viewDown')}</span>
              </button>
            );
          }

          return (
            <section
              key={b._id}
              className="card"
              style={{
                borderLeft: `5px solid ${isResolved ? 'var(--g)' : '#b42318'}`,
                background: isResolved ? '#ffffff' : '#fffafa',
                display: 'grid',
                gap: 12,
              }}
            >
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <span
                    className="pill"
                    style={
                      isResolved
                        ? { background: '#E6F4EE', color: '#165B43', fontWeight: 700 }
                        : { background: '#fee4e2', color: '#b42318', fontWeight: 700 }
                    }
                  >
                    {isResolved ? t('resolved').toUpperCase() : `SOS · ${latest.reason || t('sosEmergency')}`}
                  </span>
                  <span className="pill" style={{ marginLeft: 8 }}>
                    {latest.triggeredByRole === 'professional' ? t('triggeredByPro') : t('triggeredByCust')}
                  </span>
                  <h2 style={{ margin: '8px 0 2px', fontSize: 18 }}>
                    {tCat(req.category, req.category || 'Service')}
                  </h2>
                  <small style={{ color: 'var(--mut)' }}>
                    {latest.triggeredAt ? new Date(latest.triggeredAt).toLocaleString('en-IN') : '—'} · {t('status')}: <strong>{b.status}</strong> · {alerts.length}
                  </small>
                </div>
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <span className="pill">{pro.city || cust.city || '—'}</span>
                  {isResolved && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => toggleExpanded(b._id)}
                      style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                    >
                      {t('close')} ↑
                    </button>
                  )}
                </div>
              </div>

              <div className="grid">
                <div className="card" style={{ background: '#fff' }}>
                  <strong style={{ display: 'block', marginBottom: 6, color: '#912018' }}>{t('customerDetails')}</strong>
                  <div><strong>{t('fullName')}:</strong> {cust.name || '—'}</div>
                  <div><strong>{t('phone')}:</strong> {cust.phone || '—'}</div>
                  {cust.email && <div><small style={{ color: 'var(--mut)' }}>{cust.email}</small></div>}
                  {cust.phone && (
                    <a
                      href={`tel:${cust.phone}`}
                      className="btn"
                      style={{ marginTop: 10, background: '#b42318', borderColor: '#b42318', color: '#fff', justifyContent: 'center' }}
                    >
                      {t('callCustomer')} ({cust.phone})
                    </a>
                  )}
                </div>

                <div className="card" style={{ background: '#fff' }}>
                  <strong style={{ display: 'block', marginBottom: 6, color: 'var(--g-dark)' }}>{t('assignedTechnician')}</strong>
                  <div><strong>{t('fullName')}:</strong> {proUser.name || '—'}</div>
                  <div><strong>{t('phone')}:</strong> {proUser.phone || '—'}</div>
                  <div><small style={{ color: 'var(--mut)' }}>{pro.categories?.join(', ') || '—'} · {pro.city || '—'}</small></div>
                  <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    {proUser.phone && (
                      <a href={`tel:${proUser.phone}`} className="btn secondary">
                        {t('callProfessional')} ({proUser.phone})
                      </a>
                    )}
                    {pro._id && (
                      <Link to={`/admin/professionals/${pro._id}`} className="btn ghost">
                        {t('viewArrow')}
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              <div className="card" style={{ background: '#fff' }}>
                <strong style={{ display: 'block', marginBottom: 6 }}>{t('exactLocationGps')}</strong>
                <div><strong>{t('serviceAddress')}:</strong> {req.address || '—'}</div>
                <div>
                  <strong>GPS:</strong>{' '}
                  {gpsLat != null && gpsLng != null ? `${Number(gpsLat).toFixed(5)}, ${Number(gpsLng).toFixed(5)}` : t('gpsNotCaptured')}
                </div>
                {proLive?.lat != null && proLive?.lng != null && (
                  <div>
                    <strong>{t('proLiveGpsTitle')}:</strong> {Number(proLive.lat).toFixed(5)}, {Number(proLive.lng).toFixed(5)}
                  </div>
                )}
                <div className="row" style={{ gap: 8, marginTop: 10 }}>
                  {gpsLat != null && gpsLng != null && (
                    <a
                      href={`https://maps.google.com/?q=${gpsLat},${gpsLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn"
                    >
                      {t('openGoogleMaps')}
                    </a>
                  )}
                  <a href="tel:112" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>
                    {t('callPolice112')}
                  </a>
                </div>
              </div>

              {isResolved ? (
                <div className="card" style={{ background: '#E6F4EE', borderColor: '#b7e1cd' }}>
                  <strong style={{ color: '#165B43' }}>{t('resolved')} · {b.sosResolvedBy?.name || 'Admin'}</strong>
                  <small style={{ display: 'block', color: '#112A22', marginTop: 2 }}>
                    {new Date(b.sosResolvedAt).toLocaleString('en-IN')}
                    {b.sosResolutionNote ? ` · ${b.sosResolutionNote}` : ''}
                  </small>
                </div>
              ) : (
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <input
                    value={notes[b._id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [b._id]: e.target.value }))}
                    placeholder={t('notes')}
                    maxLength={300}
                    style={{ flex: 1, minWidth: 220 }}
                  />
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={busyId === b._id}
                    onClick={() => resolveSos(b._id)}
                  >
                    {busyId === b._id ? '…' : t('markResolved')}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
