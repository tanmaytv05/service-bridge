import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

export default function AdminSos() {
  const { user } = useAuth();
  const { t, tCat } = useLang();
  const isSuperAdmin = user?.role === 'admin';
  const [items, setItems] = useState(null);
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

      {msg && <p className="error" role="alert">{msg}</p>}
      {items === null && !msg && <p>Loading…</p>}
      {items?.length === 0 && (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--mut)' }}>No SOS emergency alerts recorded.</p>
        </div>
      )}

      <div style={{ display: 'grid', gap: 14 }}>
        {items?.map((b) => {
          const alerts = [...(b.sosAlerts || [])].reverse();
          const latest = alerts[0] || {};
          const cust = b.customerId || {};
          const pro = b.professionalId || {};
          const proUser = pro.userId || {};
          const req = b.requestId || {};
          const gpsLat = latest.lat ?? req.location?.coordinates?.[1] ?? null;
          const gpsLng = latest.lng ?? req.location?.coordinates?.[0] ?? null;
          const proLive = b.proLiveLocation;

          return (
            <section
              key={b._id}
              className="card"
              style={{ borderLeft: '5px solid #b42318', background: '#fffafa', display: 'grid', gap: 12 }}
            >
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <span className="pill" style={{ background: '#fee4e2', color: '#b42318', fontWeight: 700 }}>
                    SOS · {latest.reason || 'Emergency Alert'}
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
            </section>
          );
        })}
      </div>
    </main>
  );
}
