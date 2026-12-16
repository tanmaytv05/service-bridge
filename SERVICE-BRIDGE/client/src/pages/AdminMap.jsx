import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { CITIES } from '../cities.js';
import MapView from './MapView.jsx';
import '../phase2.css';

export default function AdminMap() {
  const { user } = useAuth();
  const { t } = useLang();
  const isSuperAdmin = user?.role === 'admin';
  const [city, setCity] = useState(isSuperAdmin ? '' : (user?.managedDistrict || 'Shivamogga'));
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const params = {};
    if (status) params.status = status;
    if (isSuperAdmin && city) params.city = city;
    api.get('/admin/professionals/map', { params })
      .then((r) => setItems(r.data.data.items || []))
      .catch((e) => setMsg(errorText(e)));
  }, [status, city, isSuperAdmin]);

  const categories = useMemo(() => {
    const set = new Set();
    items.forEach((p) => (p.categories || []).forEach((c) => set.add(c)));
    return [...set].sort();
  }, [items]);

  const filtered = useMemo(
    () => items.filter((p) => !category || (p.categories || []).includes(category)),
    [items, category]
  );

  const mappedItems = useMemo(
    () =>
      filtered
        .filter((p) => Array.isArray(p.location?.coordinates) && p.location.coordinates.length >= 2)
        .map((p) => ({
          _id: p._id,
          name: p.userId?.name || 'Unnamed account',
          subtitle: `${(p.categories || []).join(', ')} · ${p.availability || 'available'} · ${p.status.replace('_', ' ')}`,
          location: p.location,
        })),
    [filtered]
  );

  const center = useMemo(() => {
    const activeCity = isSuperAdmin ? city : user?.managedDistrict;
    if (activeCity && CITIES[activeCity]) return CITIES[activeCity];
    if (mappedItems.length > 0) {
      const [lng, lat] = mappedItems[0].location.coordinates;
      return { lat, lng };
    }
    return CITIES.Shivamogga;
  }, [isSuperAdmin, city, user?.managedDistrict, mappedItems]);

  const districtLabel = isSuperAdmin ? (city || t('allDistricts')) : (user?.managedDistrict || t('assignedDistrictLabel'));

  return (
    <main className="wrap">
      <Link to={isSuperAdmin ? '/admin' : '/manager'}>{t('backToVerification')}</Link>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>{t('districtMap')}</h1>
          <p style={{ margin: 0, color: 'var(--mut)' }}>
            {t('districtMapSub')} <strong>{districtLabel}</strong>.
          </p>
        </div>
        <span className="pill">{mappedItems.length} {t('pinnedCount')} · {filtered.length} {t('totalCount')}</span>
      </div>

      {msg && <p className="error" role="alert">{msg}</p>}

      <div className="row" style={{ margin: '14px 0', gap: 10 }}>
        {isSuperAdmin && (
          <label style={{ minWidth: 170 }}>
            {t('city')}
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">{t('allCities')}</option>
              {Object.keys(CITIES).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        )}
        <label style={{ minWidth: 170 }}>
          {t('status')}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('allActive')}</option>
            <option value="approved">{t('approved')}</option>
            <option value="under_review">{t('underReview')}</option>
            <option value="pending">{t('pending')}</option>
            <option value="suspended">{t('suspended')}</option>
          </select>
        </label>
        <label style={{ minWidth: 190 }}>
          {t('serviceCategory')}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('allCategories')}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      <MapView center={center} centerLabel={districtLabel} items={mappedItems} />

      <h2 style={{ marginTop: 22 }}>{t('professionalsIn')} {districtLabel}</h2>
      {filtered.length === 0 ? (
        <p style={{ color: 'var(--mut)' }}>{t('noProsMapFilter')}</p>
      ) : (
        <div className="grid">
          {filtered.map((p) => {
            const hasCoords = Array.isArray(p.location?.coordinates) && p.location.coordinates.length >= 2;
            return (
              <div className="card" key={p._id}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{p.userId?.name || t('unnamedAccount')}</strong>
                  <span className={`badge ${p.status}`}>{p.status.replace('_', ' ')}</span>
                </div>
                <small>{(p.categories || []).join(', ')} · {p.city}</small>
                <small>{t('availability')}: <strong>{p.availability || 'available'}</strong> · {p.experienceYears || 0} {t('yearsExp')}</small>
                {p.userId?.phone && <small>{t('phone')}: {p.userId.phone}</small>}
                {p.serviceAreas?.length > 0 && <small>{t('serviceAreas')}: {p.serviceAreas.join(', ')}</small>}
                <small style={{ color: hasCoords ? 'var(--g)' : 'var(--mut)' }}>
                  {hasCoords
                    ? `${t('gpsPinned')} (${p.location.coordinates[1].toFixed(4)}, ${p.location.coordinates[0].toFixed(4)})`
                    : t('gpsNotSetPro')}
                </small>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
