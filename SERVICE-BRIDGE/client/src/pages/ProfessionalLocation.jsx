import { useState } from 'react';
import { api, errorText } from '../api.js';
import { CITIES } from '../cities.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { getBrowserDistrict } from '../utils/districtLocation.js';

export default function ProfessionalLocation({ profile, onChange }) {
  const { t } = useLang();
  const [msg, setMsg] = useState({ t: '', ok: true });
  const save = async (fn, ok) => { try { await fn(); await onChange(); setMsg({ t: ok, ok: true }); } catch (e) { setMsg({ t: errorText(e), ok: false }); } };
  const putLoc = (lat, lng) => api.put('/professionals/location', { lat, lng });

  const gps = () => navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const detected = await getBrowserDistrict();
      if (detected && profile.city && detected.toLowerCase() !== profile.city.toLowerCase()) {
        setMsg({
          t: `Live location detected ${detected}, which does not match your chosen city (${profile.city}). Please update your city in Step 1 to match your live location.`,
          ok: false,
        });
        return;
      }
      save(() => putLoc(pos.coords.latitude, pos.coords.longitude), t('locationSaved'));
    },
    () => setMsg({ t: 'Permission denied. Use your city centre instead.', ok: false })
  );

  return (
    <>
      <h2>{t('locationAvailability')}</h2>
      <div className="card">
        <p>{profile.location ? t('locSavedNote') : t('noLocSavedNote')}</p>
        <div className="row">
          <button className="btn ghost" onClick={gps}>{t('useCurrentLoc')}</button>
          {Object.entries(CITIES).map(([n, c]) => <button key={n} className="btn ghost" onClick={() => save(() => putLoc(c.lat, c.lng), t('locationSaved'))}>{n} {t('centre')}</button>)}
        </div>
        <label>{t('availability')}
          <select value={profile.availability} onChange={(e) => save(() => api.put('/professionals/availability', { availability: e.target.value }), t('availabilityUpdated'))}>
            <option value="available">{t('availAvailable')}</option><option value="busy">{t('availBusy')}</option><option value="offline">{t('availOffline')}</option>
          </select>
        </label>
        {msg.t && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.t}</p>}
        <small>{t('offlineVisibilityNote')}</small>
      </div>
    </>
  );
}
