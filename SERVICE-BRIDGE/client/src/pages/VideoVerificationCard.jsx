import { useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import { socket } from '../socket.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import VideoRoom from './VideoRoom.jsx';

const SLOTS = [
  '09:00 AM - 10:00 AM',
  '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM',
  '02:00 PM - 03:00 PM',
  '04:00 PM - 05:00 PM',
  '06:00 PM - 07:00 PM',
];

export default function VideoVerificationCard() {
  const { t } = useLang();
  const today = new Date().toISOString().slice(0, 10);
  const [s, setS] = useState(undefined);
  const [msg, setMsg] = useState('');
  const [joined, setJoined] = useState(false);
  const [slotDate, setSlotDate] = useState(today);
  const [slotTime, setSlotTime] = useState(SLOTS[1]);

  const load = () => api.get('/video-verification/mine').then((r) => setS(r.data.data.session)).catch((e) => setMsg(errorText(e)));
  useEffect(() => {
    load();
    const tmr = setInterval(load, 8000);
    socket.on('notification', load);
    return () => { clearInterval(tmr); socket.off('notification', load); };
  }, []);

  async function request(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api.post('/video-verification/request', { preferredSlot: `${slotDate} · ${slotTime}` });
      await load();
    } catch (err) {
      setMsg(errorText(err));
    }
  }
  if (s === undefined) return null;
  return (
    <>
      <h2>{t('interviewTitle')}</h2>
      <div className="card">
        {(!s || (s.status === 'COMPLETED' && s.result === 'FAILED')) && (
          <form onSubmit={request} style={{ display: 'grid', gap: 10 }}>
            <div className="row">
              <label style={{ flex: 1, minWidth: 160 }}>
                {t('preferredDate')}
                <input type="date" min={today} value={slotDate} onChange={(e) => setSlotDate(e.target.value)} required />
              </label>
              <label style={{ flex: 1, minWidth: 190 }}>
                {t('interviewSlot')}
                <select value={slotTime} onChange={(e) => setSlotTime(e.target.value)}>
                  {SLOTS.map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                </select>
              </label>
            </div>
            <button className="btn">{t('requestInterview')}</button>
          </form>
        )}
        {s?.status === 'REQUESTED' && (
          <p>
            {t('interviewRequestedNote')}
            {s.preferredSlot && <> ({t('interviewSlot')}: <strong>{s.preferredSlot}</strong>)</>}
          </p>
        )}
        {s?.status === 'LIVE' && !joined && <button type="button" className="btn" onClick={() => setJoined(true)}>Start / Join Call</button>}
        {s?.status === 'LIVE' && joined && <VideoRoom sessionId={s._id} onEndCall={() => setJoined(false)} />}
        {s?.status === 'COMPLETED' && <p>{t('lastResult')}: <strong>{s.result}</strong>{s.notes && ` (${s.notes})`}</p>}
        {msg && <p className="error" role="alert">{msg}</p>}
        <small>{t('videoConsentNote')}</small>
      </div>
    </>
  );
}
