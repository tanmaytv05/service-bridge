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
  const [msg, setMsg] = useState('');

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
      showAlertPopup('SOS emergency marked as resolved.', 'SOS Resolved');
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
          <h1 style={{ margin: 0, color: '#912018' }}>SOS Emergency Alerts</h1>
          <small style={{ color: 'var(--mut)' }}>
            {isSuperAdmin ? 'All platform SOS alerts' : `SOS alerts in ${user?.managedDistrict || 'your district'}`}
          </small>
        </div>
        <button type="button" className="btn ghost" onClick={load}>Refresh</button>
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 14 }}>
        <button type="button" className={filter === 'active' ? 'btn' : 'btn ghost'} onClick={() => setFilter('active')}>
          Active ({activeItems.length})
        </button>
        <button type="button" className={filter === 'resolved' ? 'btn' : 'btn ghost'} onClick={() => setFilter('resolved')}>
          Resolved ({resolvedItems.length})
        </button>
        <button type="button" className={filter === 'all' ? 'btn' : 'btn ghost'} onClick={() => setFilter('all')}>
          All ({(items || []).length})
        </button>
      </div>

      {msg && <p className="error" role="alert">{msg}</p>}
      {items === null && !msg && <p>Loading…</p>}
      {items !== null && visible.length === 0 && (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--mut)' }}>
            {filter === 'active' ? 'No active SOS alerts.' : 'No SOS emergency alerts in this view.'}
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
                    {isResolved ? 'RESOLVED' : `SOS · ${latest.reason || 'Emergency Alert'}`}
                  </span>
                  <h2 style={{ margin: '8px 0 2px', fontSize: 18 }}>
                    {tCat(req.category, req.category || 'Service')} Booking
                  </h2>
                  <small style={{ color: 'var(--mut)' }}>
                    Triggered: {latest.triggeredAt ? new Date(latest.triggeredAt).toLocaleString('en-IN') : '—'} · Status: <strong>{b.status}</strong> · Alerts: {alerts.length}
                  </small>
                </div>
                <span className="pill">{pro.city || cust.city || '—'}</span>
              </div>

              <div className="grid">
                <div className="card" style={{ background: '#fff' }}>
                  <strong style={{ display: 'block', marginBottom: 6, color: '#912018' }}>Customer Details</strong>
                  <div><strong>Name:</strong> {cust.name || '—'}</div>
                  <div><strong>Phone:</strong> {cust.phone || '—'}</div>
                  {cust.email && <div><small style={{ color: 'var(--mut)' }}>{cust.email}</small></div>}
                  {cust.phone && (
                    <a
                      href={`tel:${cust.phone}`}
                      className="btn"
                      style={{ marginTop: 10, background: '#b42318', borderColor: '#b42318', color: '#fff', justifyContent: 'center' }}
                    >
                      Call Customer ({cust.phone})
                    </a>
                  )}
                </div>

                <div className="card" style={{ background: '#fff' }}>
                  <strong style={{ display: 'block', marginBottom: 6, color: 'var(--g-dark)' }}>Assigned Professional</strong>
                  <div><strong>Name:</strong> {proUser.name || '—'}</div>
                  <div><strong>Phone:</strong> {proUser.phone || '—'}</div>
                  <div><small style={{ color: 'var(--mut)' }}>{pro.categories?.join(', ') || '—'} · {pro.city || '—'}</small></div>
                  <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    {proUser.phone && (
                      <a href={`tel:${proUser.phone}`} className="btn secondary">
                        Call Pro ({proUser.phone})
                      </a>
                    )}
                    {pro._id && (
                      <Link to={`/admin/professionals/${pro._id}`} className="btn ghost">
                        View Pro Profile
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              <div className="card" style={{ background: '#fff' }}>
                <strong style={{ display: 'block', marginBottom: 6 }}>Exact Location & GPS</strong>
                <div><strong>Service Address:</strong> {req.address || '—'}</div>
                <div>
                  <strong>Customer SOS GPS:</strong>{' '}
                  {gpsLat != null && gpsLng != null ? `${Number(gpsLat).toFixed(5)}, ${Number(gpsLng).toFixed(5)}` : 'Not shared'}
                </div>
                {proLive?.lat != null && proLive?.lng != null && (
                  <div>
                    <strong>Technician Live GPS:</strong> {Number(proLive.lat).toFixed(5)}, {Number(proLive.lng).toFixed(5)}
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
                      Open Exact GPS on Google Maps ↗
                    </a>
                  )}
                  <a href="tel:112" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>
                    Call Police (112)
                  </a>
                </div>
              </div>

              {isResolved ? (
                <div className="card" style={{ background: '#E6F4EE', borderColor: '#b7e1cd' }}>
                  <strong style={{ color: '#165B43' }}>Resolved by {b.sosResolvedBy?.name || 'Admin/Manager'}</strong>
                  <small style={{ display: 'block', color: '#112A22', marginTop: 2 }}>
                    {new Date(b.sosResolvedAt).toLocaleString('en-IN')}
                    {b.sosResolutionNote ? ` · Note: ${b.sosResolutionNote}` : ''}
                  </small>
                </div>
              ) : (
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <input
                    value={notes[b._id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [b._id]: e.target.value }))}
                    placeholder="Resolution note (optional, e.g. Called customer, issue settled)"
                    maxLength={300}
                    style={{ flex: 1, minWidth: 220 }}
                  />
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={busyId === b._id}
                    onClick={() => resolveSos(b._id)}
                  >
                    {busyId === b._id ? 'Resolving…' : 'Mark Resolved'}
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
