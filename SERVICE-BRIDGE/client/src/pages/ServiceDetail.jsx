import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { compressImage } from '../utils/compressImage.js';

export default function ServiceDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { t, tCat } = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [prices, setPrices] = useState({});

  const load = () => {
    setError('');
    return api.get(`/categories/${slug}/overview`)
      .then((r) => {
        setData(r.data.data);
        const map = {};
        (r.data.data.services || []).forEach((s) => { map[s._id] = s.price; });
        setPrices(map);
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    load();
  }, [slug]);

  const adminPatch = async (id, body, okMsg) => {
    setMsg('');
    setError('');
    try {
      await api.patch(`/categories/items/${id}`, body);
      await load();
      setMsg(okMsg);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const adminDelete = async (id) => {
    setMsg('');
    setError('');
    try {
      await api.delete(`/categories/items/${id}`);
      await load();
      setMsg('Service item deleted.');
    } catch (err) {
      setError(errorText(err));
    }
  };

  const onAdminImagePick = async (id, file) => {
    if (!file) return;
    try {
      const imageData = await compressImage(file);
      await adminPatch(id, { imageData }, 'Image updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <main className="wrap"><p className="center">{t('loadingServiceDetails')}</p></main>;
  if (error && !data) {
    return (
      <main className="wrap">
        <Link to="/">{t('backToHome')}</Link>
        <p className="error" style={{ marginTop: 12 }}>{error}</p>
      </main>
    );
  }

  const { service, services = [], analytics, professionals } = data;

  return (
    <main className="wrap">
      <Link to="/">{t('backToHome')}</Link>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 16 }}>
        <div>
          <span className="eyebrow">{t('servicesHeading')}</span>
          <h1 style={{ margin: '4px 0 0' }}>{tCat(service.slug, service.name)}</h1>
        </div>
        {user?.role === 'customer' && (
          <Link to={`/customer/requests/new?category=${encodeURIComponent(service.slug === 'all' ? '' : service.slug)}`} className="btn">
            {t('customRequest')}
          </Link>
        )}
        {user?.role === 'admin' && (
          <Link to="/admin/categories" className="btn">+ Add / manage all services</Link>
        )}
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {services.length > 0 && (
        <section style={{ marginBottom: 28 }}>
          <h2>{t('availableServices')}</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
            {services.map((item) => (
              <div className="card" key={item._id} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 14, textAlign: 'center' }}>
                <div>
                  <div style={{ position: 'relative', height: 112, borderRadius: 12, background: '#f3f6f4', display: 'grid', placeItems: 'center', overflow: 'hidden', marginBottom: 12 }}>
                    {item.imageData ? (
                      <img
                        src={item.imageData}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: 26, fontWeight: 800, color: 'var(--g)' }}>{item.name.slice(0, 2).toUpperCase()}</span>
                    )}
                    {item.etaLabel && (
                      <span style={{
                        position: 'absolute', bottom: 6, background: '#fff', color: '#165B43',
                        fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                        border: '1px solid #dce8e3', boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                      }}>
                        {item.etaLabel}
                      </span>
                    )}
                  </div>
                  <strong style={{ display: 'block', fontSize: 15, marginBottom: 4 }}>{item.name}</strong>
                  <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--g-dark)', marginBottom: 10 }}>
                    ₹{Number(item.price).toLocaleString('en-IN')}
                  </div>
                </div>

                {user?.role === 'customer' && (
                  <Link
                    to={`/customer/requests/new?category=${encodeURIComponent(item.categorySlug)}&service=${encodeURIComponent(item.name)}&price=${item.price}`}
                    className="btn"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    {t('book')}
                  </Link>
                )}

                {user?.role === 'admin' && (
                  <div style={{ display: 'grid', gap: 6, marginTop: 6, textAlign: 'left' }}>
                    <div className="row" style={{ gap: 6 }}>
                      <input
                        type="number"
                        min="1"
                        max="1000000"
                        value={prices[item._id] ?? item.price}
                        onChange={(e) => setPrices({ ...prices, [item._id]: Number(e.target.value) })}
                        aria-label={`Price for ${item.name}`}
                        style={{ flex: 1, minWidth: 70 }}
                      />
                      <button type="button" className="btn" onClick={() => adminPatch(item._id, { price: Number(prices[item._id]) }, 'Price updated.')}>
                        Save ₹
                      </button>
                    </div>
                    <label className="btn ghost" style={{ justifyContent: 'center', cursor: 'pointer', fontSize: 12 }}>
                      {item.imageData ? 'Change image' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => onAdminImagePick(item._id, e.target.files?.[0])}
                      />
                    </label>
                    {item.imageData && (
                      <button type="button" className="btn ghost" style={{ fontSize: 12 }} onClick={() => adminPatch(item._id, { imageData: '' }, 'Image removed.')}>
                        Remove image
                      </button>
                    )}
                    <button type="button" className="btn ghost" style={{ fontSize: 12 }} onClick={() => adminDelete(item._id)}>
                      Delete service
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {user?.role === 'admin' && analytics && (
        <>
          <h2>Service analytics</h2>
          <div className="grid" style={{ marginBottom: 24 }}>
            <div className="card">
              <small>Approved professionals</small>
              <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{analytics.totalProfessionals}</strong>
            </div>
            <div className="card">
              <small>Available now</small>
              <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{analytics.availableProfessionals}</strong>
            </div>
            <div className="card">
              <small>Completed jobs</small>
              <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{analytics.completedJobs}</strong>
            </div>
            <div className="card">
              <small>Average rating</small>
              <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>
                {analytics.avgRating > 0 ? `${analytics.avgRating} ★` : 'No ratings yet'}
              </strong>
              <small>{analytics.totalReviews} review(s)</small>
            </div>
            <div className="card">
              <small>Avg experience</small>
              <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{analytics.avgExperienceYears} yrs</strong>
            </div>
          </div>
        </>
      )}

      <h2>{t('professionals')} ({professionals.length})</h2>
      {professionals.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0 }}>{t('noProsInService')}</p>
        </div>
      ) : (
        <div className="grid">
          {professionals.map((p) => (
            <div className="card" key={p.id}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{p.name}</strong>
                <span className="pill">{p.availability === 'available' ? t('availAvailable') : p.availability === 'busy' ? t('availBusy') : t('availOffline')}</span>
              </div>
              <p style={{ margin: '6px 0' }}><small>{p.city} · {t('yrsExpShort').replace('{n}', p.experienceYears)}</small></p>
              <p style={{ margin: '4px 0' }}>
                <small>{p.ratingCount > 0 ? `${p.ratingAvg} ★ (${t('reviewsCount').replace('{n}', p.ratingCount)})` : t('newProfessional')}</small>
              </p>
              {p.skills?.length > 0 && <p style={{ margin: '6px 0' }}><small>{t('skillsLabel')}: {p.skills.join(', ')}</small></p>}
              {p.bio && <p style={{ margin: '6px 0 0' }}><small>{p.bio}</small></p>}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
