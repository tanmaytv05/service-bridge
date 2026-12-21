import { useState } from 'react';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { showAlertPopup } from '../utils/otpPopup.js';

export default function SosPanel({ booking, role = 'customer', reload, setMsg }) {
  const { t } = useLang();
  const isPro = role === 'professional';
  const [sosOpen, setSosOpen] = useState(false);
  const [sosReason, setSosReason] = useState(
    isPro ? 'Road accident / medical emergency on the way' : 'Different person at doorstep'
  );
  const [sosSent, setSosSent] = useState(false);
  const [sosGps, setSosGps] = useState(null);

  async function triggerSos(e) {
    e.preventDefault();
    const sendAlert = async (coords) => {
      try {
        await api.post(`/bookings/${booking._id}/sos`, {
          reason: sosReason,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        });
        setSosSent(true);
        showAlertPopup('SOS Emergency Alert sent to ServiceBridge Admin! Call 112 or 108 if in danger.', 'SOS SENT');
        await reload();
      } catch (err) {
        setMsg({ t: errorText(err), ok: false });
      }
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setSosGps(coords);
          sendAlert(coords);
        },
        () => sendAlert(null),
        { timeout: 5000 }
      );
    } else {
      sendAlert(null);
    }
  }

  const peerName = isPro
    ? (booking.customerId?.name || 'customer')
    : (booking.professionalId?.userId?.name || 'technician');

  return (
    <>
      <button
        type="button"
        className="btn ghost"
        style={{ borderColor: '#f5c2c0', color: '#b42318' }}
        onClick={() => setSosOpen((v) => !v)}
      >
        {isPro ? t('sosProBtn') : t('sosBtn')}
      </button>
      {sosOpen && (
        <form onSubmit={triggerSos} style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
          <strong style={{ color: '#912018' }}>{isPro ? t('sosProPanelTitle') : t('sosPanelTitle')}</strong>
          <small style={{ color: '#7f1d1d' }}>{isPro ? t('sosProPanelDesc') : t('sosPanelDesc')}</small>
          <select value={sosReason} onChange={(e) => setSosReason(e.target.value)}>
            {isPro ? (
              <>
                <option value="Road accident / medical emergency on the way">{t('sosAccident')}</option>
                <option value="Emergency / Unsafe situation">{t('sosUnsafe')}</option>
                <option value="Harassment or threat">{t('sosHarassment')}</option>
              </>
            ) : (
              <>
                <option value="Different person at doorstep">{t('sosMismatch')}</option>
                <option value="Emergency / Unsafe situation">{t('sosUnsafe')}</option>
                <option value="Harassment or threat">{t('sosHarassment')}</option>
              </>
            )}
          </select>
          <div className="row" style={{ gap: 8 }}>
            <button type="submit" className="btn" style={{ background: '#b42318', borderColor: '#b42318', color: '#fff' }}>{t('sendSosAdmin')}</button>
            <a href="tel:112" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>{t('callPolice112')}</a>
            {isPro && (
              <a href="tel:108" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>{t('callAmbulance108')}</a>
            )}
            <a
              href={`sms:?body=${encodeURIComponent(`SOS EMERGENCY: ServiceBridge booking ${booking._id} (${peerName}). Reason: ${sosReason}.${sosGps ? ` Location: https://maps.google.com/?q=${sosGps.lat},${sosGps.lng}` : ''}`)}`}
              className="btn ghost"
            >
              {t('alertEmergencyContact')}
            </a>
          </div>
          {sosSent && <small style={{ color: 'var(--g)', fontWeight: 700 }}>{t('sosSentConfirm')}</small>}
        </form>
      )}
    </>
  );
}
