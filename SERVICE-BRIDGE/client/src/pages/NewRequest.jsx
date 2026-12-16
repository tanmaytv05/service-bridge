import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { CITIES } from '../cities.js';
import { compressImage } from '../utils/compressImage.js';
import '../phase2.css';

const SERVICE_CITY_RADIUS_KM = 30;
const OUT_OF_AREA_MSG = 'ServiceBridge is not yet implemented in this city. Currently, we only serve Shivamogga, Davangere, Hubli, and Bengaluru.';

function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function findNearestServiceCity(lat, lng) {
  let match = null;
  let bestDist = Infinity;
  for (const [name, coords] of Object.entries(CITIES)) {
    const d = distanceKm(lat, lng, coords.lat, coords.lng);
    if (d <= SERVICE_CITY_RADIUS_KM && d < bestDist) {
      bestDist = d;
      match = name;
    }
  }
  return match;
}

export default function NewRequest() {
  const nav = useNavigate();
  const { t, tCat } = useLang();
  const [params] = useSearchParams();
  const initCat = params.get('category') || '';
  const initService = params.get('service') || '';
  const initPrice = params.get('price') || '';
  const initDesc = initService
    ? `${initService}${initPrice ? ` (Catalog price: ₹${initPrice})` : ''}`
    : '';
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const [cats, setCats] = useState([]);
  const [city, setCity] = useState('Shivamogga');
  const [gps, setGps] = useState(null);
  const [outOfArea, setOutOfArea] = useState(false);
  const [f, setF] = useState({ category: initCat, description: initDesc, address: '', preferredDate: today, preferredTime: nowTime, urgency: 'normal', instructions: '', photoData: '' });
  const [error, setError] = useState('');
  const [locBusy, setLocBusy] = useState(false);
  const [askLoc, setAskLoc] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const galleryRef = useRef(null);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { api.get('/categories').then((r) => setCats(r.data.data.items)); }, []);
  useEffect(() => () => streamRef.current?.getTracks().forEach((tr) => tr.stop()), []);
  useEffect(() => {
    if (!navigator.geolocation) return;
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') fetchGpsLocation();
          else if (res.state === 'prompt') setAskLoc(true);
        })
        .catch(() => setAskLoc(true));
    } else {
      setAskLoc(true);
    }
  }, []);
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => setError('Allow camera access, then try again.'));
    }
  }, [cameraOn]);

  const allowLiveLocation = () => {
    setAskLoc(false);
    fetchGpsLocation();
  };

  function stopCamera() {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCameraOn(false);
  }

  async function openCamera() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      return setError('Live camera is unavailable here. Use Choose from Gallery instead.');
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraOn(true);
    } catch {
      setError('Could not open camera. Check browser camera permission or choose from gallery.');
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth) return setError('Wait for camera preview to appear, then capture.');
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    let q = 0.88;
    let data = canvas.toDataURL('image/webp', q);
    while (data.length > 320000 && q > 0.5) {
      q -= 0.1;
      data = canvas.toDataURL('image/webp', q);
    }
    setF((prev) => ({ ...prev, photoData: data }));
    stopCamera();
  }

  const onPhotoPick = async (file) => {
    if (!file) return;
    setError('');
    try {
      const photoData = await compressImage(file);
      setF((prev) => ({ ...prev, photoData }));
    } catch (err) {
      setError(err.message);
    }
  };

  const fetchGpsLocation = () => {
    setError('');
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = p.coords.latitude;
        const lng = p.coords.longitude;
        setGps({ lat, lng });
        const matchedCity = findNearestServiceCity(lat, lng);
        if (matchedCity) {
          setCity(matchedCity);
          setOutOfArea(false);
        } else {
          setOutOfArea(true);
          setError(OUT_OF_AREA_MSG);
        }
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`);
          if (res.ok) {
            const data = await res.json();
            if (data?.display_name) {
              setF((prev) => ({ ...prev, address: data.display_name.slice(0, 300) }));
            }
          }
        } catch {
          // GPS coordinates still saved even if reverse geocoding is offline
        } finally {
          setLocBusy(false);
        }
      },
      () => {
        setLocBusy(false);
        setError('Location permission denied. Using the city centre instead.');
      }
    );
  };

  async function submit(e) {
    e.preventDefault(); setError('');
    if (gps && outOfArea) {
      setError(OUT_OF_AREA_MSG);
      return;
    }
    const cur = new Date();
    const curDate = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    const curTime = `${String(cur.getHours()).padStart(2, '0')}:${String(cur.getMinutes()).padStart(2, '0')}`;
    if (f.preferredDate < curDate || (f.preferredDate === curDate && f.preferredTime < curTime)) {
      setError('Time cannot be in the past. Select the current time or a future time.');
      return;
    }
    const pos = gps || CITIES[city];
    try { await api.post('/service-requests', { ...f, ...pos }); nav('/customer/requests'); }
    catch (err) { setError(errorText(err)); }
  }

  return (
    <main className="wrap narrow">
      <h1>{t('newRequest')}</h1>
      {askLoc && (
        <div className="card" role="dialog" aria-label={t('allowLocationTitle')} style={{ marginBottom: 14, borderLeft: '4px solid var(--g)' }}>
          <strong>{t('allowLocationTitle')}</strong>
          <small style={{ display: 'block', margin: '4px 0 10px' }}>{t('allowLocationDesc')}</small>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={allowLiveLocation}>{t('allow')}</button>
            <button type="button" className="btn ghost" onClick={() => setAskLoc(false)}>{t('notNow')}</button>
          </div>
        </div>
      )}
      <form className="card" onSubmit={submit}>
        <label>{t('servicesHeading')}<select value={f.category} onChange={set('category')} required><option value="">Choose…</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{tCat(c.slug, c.name)}</option>)}</select></label>
        <label>{t('describeProblem')}<input value={f.description} onChange={set('description')} required /></label>
        <label>{t('address')}<input value={f.address} onChange={set('address')} required /></label>
        <label>{t('city')}<select value={city} onChange={(e) => { setCity(e.target.value); setGps(null); setOutOfArea(false); setError(''); }}>{Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}</select></label>
        <button type="button" className="btn ghost" disabled={locBusy} onClick={fetchGpsLocation}>{locBusy ? t('searching') : t('useMyLocation')}</button>
        <label>{t('preferredDate')}<input type="date" min={today} value={f.preferredDate} onChange={set('preferredDate')} required /></label>
        <label>{t('preferredTime')}<input type="time" min={f.preferredDate === today ? nowTime : undefined} value={f.preferredTime} onChange={set('preferredTime')} required /></label>
        <label>{t('urgency')}<select value={f.urgency} onChange={set('urgency')}><option value="normal">Normal</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option></select></label>
        <label>{t('extraInstructions')}<input value={f.instructions} onChange={set('instructions')} /></label>

        <div style={{ display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: 14, color: '#526963' }}>{t('photoOfIssue')}</strong>
          <div className="row" style={{ gap: 8 }}>
            {!cameraOn && (
              <button type="button" className="btn ghost" onClick={openCamera}>
                {t('openCamera')}
              </button>
            )}
            <button type="button" className="btn ghost" onClick={() => galleryRef.current?.click()}>
              {t('chooseGallery')}
            </button>
            <input
              ref={galleryRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => onPhotoPick(e.target.files?.[0])}
            />
          </div>
          {cameraOn && (
            <div style={{ display: 'grid', gap: 8 }}>
              <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxWidth: 360, borderRadius: 12, background: '#111' }} />
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="btn" onClick={capturePhoto}>{t('capturePhoto')}</button>
                <button type="button" className="btn ghost" onClick={stopCamera}>{t('closeCamera')}</button>
              </div>
            </div>
          )}
          {f.photoData && (
            <div style={{ display: 'grid', gap: 8 }}>
              <img src={f.photoData} alt="Issue preview" style={{ width: '100%', maxWidth: 320, maxHeight: 240, objectFit: 'contain', background: '#f3f6f4', borderRadius: 10, border: '1px solid var(--bd)' }} />
              <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setF({ ...f, photoData: '' })}>{t('removePhoto')}</button>
            </div>
          )}
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn">{t('postRequest')}</button>
        <small>Your address is shared only with the professional you book.</small>
      </form>
    </main>
  );
}
