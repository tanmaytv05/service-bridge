import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { CITIES } from '../cities.js';
import MapView from './MapView.jsx';
import '../phase2.css';

export default function CustomerHome() {
  const { t, tCat } = useLang();
  const [cats, setCats] = useState([]);
  const [place, setPlace] = useState('Shivamogga'); // city name or 'gps'
  const [gps, setGps] = useState(null);
  const [category, setCategory] = useState('');
  const [radiusKm, setRadiusKm] = useState(10);
  const [minExperience, setMinExperience] = useState(0);
  const [minRating, setMinRating] = useState(0);
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');

  const center = place === 'gps' && gps ? gps : CITIES[place] || CITIES.Shivamogga;

  useEffect(() => { api.get('/categories').then((r) => setCats(r.data.data.items)).catch((e) => setMsg(errorText(e))); }, []);
  useEffect(() => {
    setItems(null);
    api.get('/locations/nearby', { params: { lat: center.lat, lng: center.lng, radiusKm, minExperience, minRating, ...(category && { category }) } })
      .then((r) => { setItems(r.data.data.items); setMsg(''); })
      .catch((e) => { setItems([]); setMsg(errorText(e)); });
  }, [center.lat, center.lng, category, radiusKm, minExperience, minRating]);

  function useMyLocation() {
    if (!navigator.geolocation) return setMsg('Your browser has no location support. Choose a city instead.');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setPlace('gps'); },
      () => setMsg('Location permission denied. Choose your city instead.')
    );
  }

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>{t('findProsNearYou')}</h1><Link to="/customer/requests/new" className="btn">{t('createServiceRequest')}</Link></div>
      <div className="card">
        <div className="row">
          <label>{t('city')}
            <select value={place === 'gps' ? '' : place} onChange={(e) => setPlace(e.target.value)}>
              {place === 'gps' && <option value="">{t('useMyLocation')}</option>}
              {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <button className="btn ghost" onClick={useMyLocation}>{t('useMyLocation')}</button>
          <label>{t('servicesHeading')}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t('allServices')}</option>
              {cats.map((c) => <option key={c.slug} value={c.slug}>{tCat(c.slug, c.name)}</option>)}
            </select>
          </label>
          <label>{t('distance')}
            <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
              {[5, 10, 25, 50].map((r) => <option key={r} value={r}>{t('withinKm').replace('{r}', r)}</option>)}
            </select>
          </label>
          <label>{t('experience')}
            <select value={minExperience} onChange={(e) => setMinExperience(Number(e.target.value))}>
              <option value={0}>{t('any')}</option><option value={2}>{t('yearsPlus').replace('{n}', 2)}</option><option value={5}>{t('yearsPlus').replace('{n}', 5)}</option>
            </select>
          </label>
        </div>
        <label style={{ maxWidth: 200 }}>{t('minRating')}<select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))}><option value={0}>{t('any')}</option><option value={3}>{t('starsAndUp').replace('{n}', 3)}</option><option value={4}>{t('starsAndUp').replace('{n}', 4)}</option></select></label>
        <small>{t('priceFilterNote')}</small>
      </div>
      {msg && <p className="error" role="alert">{msg}</p>}
      {items && <MapView center={center} items={items} />}
      <h2>{items === null ? t('searching') : t('prosFound').replace('{n}', items.length)}</h2>
      {items?.length === 0 && !msg && <p>{t('noProsFound')}</p>}
    </main>
  );
}
