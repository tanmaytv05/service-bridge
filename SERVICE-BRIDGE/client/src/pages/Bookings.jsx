import { useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { socket } from '../socket.js';
import PhotoViewerModal from '../components/PhotoViewerModal.jsx';
import { showAlertPopup, showOtpPopup } from '../utils/otpPopup.js';
import '../phase2.css';

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve; s.onerror = () => reject(new Error('Could not load the payment window'));
    document.body.appendChild(s);
  });
}

const STEP = { CONFIRMED: 'arrival', COMPLETION_PENDING: 'completion' };

function ReviewBox({ b, reload }) {
  const { t } = useLang();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [err, setErr] = useState('');
  async function send(e) {
    e.preventDefault(); setErr('');
    try { await api.post('/reviews', { bookingId: b._id, rating, comment }); await reload(); } catch (x) { setErr(errorText(x)); }
  }
  return (
    <form onSubmit={send} style={{ display: 'grid', gap: 8 }}>
      <strong>{t('rateProfessional')}</strong>
      <label>Rating<select value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}</select></label>
      <label>Comment (optional)<input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn ghost">{t('submitReview')}</button>
    </form>
  );
}

function ExtraPartForm({ b, reload }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [err, setErr] = useState('');
  async function send(e) {
    e.preventDefault();
    setErr('');
    try {
      await api.post(`/bookings/${b._id}/extra-parts`, { title, price: Number(price) });
      setTitle('');
      setPrice('');
      setOpen(false);
      await reload();
    } catch (x) { setErr(errorText(x)); }
  }
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>{t('addExtraPart')}</button>;
  return (
    <form onSubmit={send} style={{ display: 'grid', gap: 8, padding: 10, borderRadius: 10, background: 'var(--sf)' }}>
      <label>{t('partName')}<input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} maxLength={120} /></label>
      <label>{t('partPrice')}<input type="number" min="1" max="100000" value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row"><button className="btn">{t('requestApproval')}</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}>{t('close')}</button></div>
    </form>
  );
}

function ComplaintBox({ b, reload }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('service_quality');
  const [description, setDescription] = useState('');
  const [err, setErr] = useState('');
  async function send(e) {
    e.preventDefault(); setErr('');
    try { await api.post('/complaints', { bookingId: b._id, type, description }); setOpen(false); await reload(); } catch (x) { setErr(errorText(x)); }
  }
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>{t('reportProblem')}</button>;
  return (
    <form onSubmit={send} style={{ display: 'grid', gap: 8 }}>
      <label>{t('complaintType')}<select value={type} onChange={(e) => setType(e.target.value)}><option value="service_quality">{t('serviceQuality')}</option><option value="no_show">{t('noShow')}</option><option value="payment">{t('payment')}</option><option value="behaviour">{t('behaviour')}</option><option value="other">{t('other')}</option></select></label>
      <label>{t('whatHappened')}<input value={description} onChange={(e) => setDescription(e.target.value)} required minLength={10} /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row"><button className="btn">{t('sendComplaint')}</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}>{t('close')}</button></div>
    </form>
  );
}

function BookingCard({ b, role, reload }) {
  const { t } = useLang();
  const [otp, setOtp] = useState('');       // customer: the generated OTP shown on screen
  const [entry, setEntry] = useState('');   // professional: OTP typed in
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [professionalPhoto, setProfessionalPhoto] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [liveLoc, setLiveLoc] = useState(b.proLiveLocation || null);
  const [sharingGps, setSharingGps] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [sosReason, setSosReason] = useState('Different person at doorstep');
  const [sosSent, setSosSent] = useState(false);
  const [sosGps, setSosGps] = useState(null);
  const kind = STEP[b.status];

  useEffect(() => {
    setLiveLoc(b.proLiveLocation || null);
  }, [b.proLiveLocation]);

  useEffect(() => {
    const onLoc = (payload) => {
      if (payload?.bookingId === b._id) {
        setLiveLoc({ lat: payload.lat, lng: payload.lng, updatedAt: payload.updatedAt });
      }
    };
    socket.on('booking:location', onLoc);
    return () => socket.off('booking:location', onLoc);
  }, [b._id]);

  useEffect(() => {
    if (!sharingGps || role !== 'professional') return;
    let active = true;
    const pushLoc = () => {
      navigator.geolocation?.getCurrentPosition(
        async (pos) => {
          if (!active) return;
          try {
            const r = await api.post(`/bookings/${b._id}/location`, { lat: pos.coords.latitude, lng: pos.coords.longitude });
            setLiveLoc(r.data.data.proLiveLocation);
          } catch {}
        },
        () => {
          if (active) setMsg({ t: 'Location permission denied for live GPS.', ok: false });
          setSharingGps(false);
        }
      );
    };
    pushLoc();
    const tmr = setInterval(pushLoc, 15000);
    return () => { active = false; clearInterval(tmr); };
  }, [sharingGps, role, b._id]);

  async function triggerSos(e) {
    e.preventDefault();
    const sendAlert = async (coords) => {
      try {
        await api.post(`/bookings/${b._id}/sos`, {
          reason: sosReason,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        });
        setSosSent(true);
        showAlertPopup('SOS Emergency Alert sent to ServiceBridge Admin! Call 112 if in danger.', 'SOS SENT');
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
  const act = async (fn, okText) => {
    setMsg({ t: '', ok: false });
    try { const r = await fn(); await reload(); if (okText) setMsg({ t: okText, ok: true }); return r; }
    catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };
  const generate = async () => {
    const r = await act(() => api.post(`/otp/${b._id}/${kind}/generate`));
    if (r?.data?.data?.otp) {
      setOtp(r.data.data.otp);
      showOtpPopup(r.data.data.otp);
    }
    else if (r?.data?.data?.delivery === 'sms') setMsg({ t: 'OTP sent via SMS to your registered mobile number (expires in 5 minutes).', ok: true });
    else if (r?.data?.data?.delivery === 'email') setMsg({ t: 'OTP sent to your registered email address (expires in 5 minutes).', ok: true });
  };
  async function pay() {
    const r = await act(() => api.post('/payments/order', { bookingId: b._id }));
    if (!r) return;
    const o = r.data.data;
    try { await loadRazorpay(); } catch (e) { return setMsg({ t: e.message, ok: false }); }
    const rz = new window.Razorpay({
      key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: 'ServiceBridge', description: `${b.requestId?.category} service`,
      handler: (resp) => act(() => api.post('/payments/verify', resp), 'Payment successful'),
    });
    rz.on('payment.failed', (f) => setMsg({ t: `Payment failed: ${f.error?.description || 'try again'}`, ok: false }));
    rz.open();
  }
  async function refund() {
    const reason = window.prompt('Why are you requesting a refund?');
    if (!reason) return;
    try {
      const mine = (await api.get('/payments/mine')).data.data.items.find((p) => p.bookingId === b._id && p.status === 'PAID');
      if (!mine) return setMsg({ t: 'No paid payment found', ok: false });
      await api.post(`/payments/${mine._id}/refund-request`, { reason });
      setMsg({ t: 'Refund requested. An admin will review it.', ok: true });
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  }
  const cancel = async () => {
    const reason = window.prompt('Reason for cancelling (optional)');
    if (reason !== null) act(() => api.post(`/bookings/${b._id}/cancel`, { reason }));
  };
  async function showProfessionalPhoto() {
    setPhotoLoading(true);
    setMsg({ t: '', ok: false });
    try {
      const r = await api.get(`/bookings/${b._id}/professional-photo`);
      setProfessionalPhoto(r.data.data.photoData);
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
    finally { setPhotoLoading(false); }
  }

  return (
    <div className="card">
      <strong>{b.requestId?.category}</strong> <span className={`badge ${b.status === 'CANCELLED' ? 'rejected' : b.status === 'COMPLETED' ? '' : 'pending'}`}>{b.status.replace('_', ' ')}</span>
      <span>{b.requestId?.description}</span>
      <PhotoViewerModal src={b.requestId?.photoData} alt="Reported issue" style={{ width: '100%', maxWidth: 260, maxHeight: 220, margin: '6px 0' }} />
      <span>₹{b.amountPaise / 100} · {b.requestId?.preferredDate} {b.requestId?.preferredTime}</span>
      {role === 'customer' ? <small>Professional: {b.professionalId?.userId?.name}</small> : <small>Customer: {b.customerId?.name} · {b.requestId?.address}</small>}

      {role === 'customer' && ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(b.status) && <>
        <button className="btn ghost" disabled={photoLoading} onClick={showProfessionalPhoto}>{photoLoading ? '…' : t('checkWhoArrives')}</button>
        {professionalPhoto && <img src={professionalPhoto} alt={`Camera photo of ${b.professionalId?.userId?.name || 'your professional'}`} style={{ width: 180, maxWidth: '100%', borderRadius: 10 }} />}
        {liveLoc?.lat != null && liveLoc?.lng != null && (
          <div style={{ padding: 10, borderRadius: 10, background: 'var(--gl)', display: 'grid', gap: 4 }}>
            <strong style={{ fontSize: 13 }}>{t('proLiveGpsTitle')}</strong>
            <small>{t('lastUpdated')}: {liveLoc.updatedAt ? new Date(liveLoc.updatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }) : 'now'}</small>
            <a
              href={`https://www.openstreetmap.org/?mlat=${liveLoc.lat}&mlon=${liveLoc.lng}#map=16/${liveLoc.lat}/${liveLoc.lng}`}
              target="_blank"
              rel="noreferrer"
              style={{ fontWeight: 700, fontSize: 13 }}
            >
              {t('trackProMap')} →
            </a>
          </div>
        )}
        <button
          type="button"
          className="btn ghost"
          style={{ borderColor: '#f5c2c0', color: '#b42318' }}
          onClick={() => setSosOpen((v) => !v)}
        >
          {t('sosBtn')}
        </button>
        {sosOpen && (
          <form onSubmit={triggerSos} style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
            <strong style={{ color: '#912018' }}>{t('sosPanelTitle')}</strong>
            <small style={{ color: '#7f1d1d' }}>{t('sosPanelDesc')}</small>
            <select value={sosReason} onChange={(e) => setSosReason(e.target.value)}>
              <option value="Different person at doorstep">{t('sosMismatch')}</option>
              <option value="Emergency / Unsafe situation">{t('sosUnsafe')}</option>
              <option value="Harassment or threat">{t('sosHarassment')}</option>
            </select>
            <div className="row" style={{ gap: 8 }}>
              <button type="submit" className="btn" style={{ background: '#b42318', borderColor: '#b42318' }}>{t('sendSosAdmin')}</button>
              <a href="tel:112" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>{t('callPolice112')}</a>
              <a
                href={`sms:?body=${encodeURIComponent(`SOS EMERGENCY: ServiceBridge booking ${b._id} with ${b.professionalId?.userId?.name || 'technician'}. Reason: ${sosReason}.${sosGps ? ` Location: https://maps.google.com/?q=${sosGps.lat},${sosGps.lng}` : ''}`)}`}
                className="btn ghost"
              >
                {t('alertEmergencyContact')}
              </a>
            </div>
            {sosSent && <small style={{ color: 'var(--g)', fontWeight: 700 }}>{t('sosSentConfirm')}</small>}
          </form>
        )}
      </>}
      {role === 'professional' && ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(b.status) && (
        <button
          type="button"
          className={sharingGps ? 'btn' : 'btn ghost'}
          onClick={() => setSharingGps((v) => !v)}
        >
          {sharingGps ? t('stopLiveGps') : t('shareLiveGps')}
        </button>
      )}
      {role === 'customer' && b.status === 'CONFIRMED' && <small>When the professional arrives, check that it is the person you booked, then share the arrival OTP.</small>}
      {role === 'customer' && kind && <button className="btn" onClick={generate}>{kind === 'arrival' ? t('getArrivalOtp') : t('getCompletionOtp')}</button>}
      {role === 'customer' && otp && <div><span style={{ fontSize: 28, fontWeight: 700, letterSpacing: 6 }}>{otp}</span><br /><small>Valid for 10 minutes. Share it only with the professional at your door.</small></div>}
      {role === 'customer' && b.status === 'IN_PROGRESS' && <small>Work in progress.</small>}

      {role === 'professional' && kind && (
        <form onSubmit={(e) => { e.preventDefault(); act(() => api.post(`/otp/${b._id}/${kind}/verify`, { otp: entry }), kind === 'arrival' ? 'Verified. Work started.' : 'Job completed.').then(() => setEntry('')); }} style={{ display: 'grid', gap: 8 }}>
          <label>{kind === 'arrival' ? t('getArrivalOtp') : t('getCompletionOtp')}<input inputMode="numeric" maxLength={6} value={entry} onChange={(e) => setEntry(e.target.value)} required /></label>
          <button className="btn">{kind === 'arrival' ? t('verifyStartWork') : t('verifyCompleteJob')}</button>
        </form>
      )}
      {b.extraParts?.length > 0 && (
        <div style={{ display: 'grid', gap: 6, padding: 10, borderRadius: 10, background: 'var(--sf)' }}>
          <strong style={{ fontSize: 13 }}>{t('extraParts')}</strong>
          {b.extraParts.map((p) => (
            <div key={p._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <small>
                <strong>{p.title}</strong> · ₹{p.amountPaise / 100} ·{' '}
                <span className={`badge ${p.status === 'PENDING' ? 'pending' : p.status === 'REJECTED' ? 'rejected' : ''}`}>
                  {p.status === 'PENDING' ? t('partPending') : p.status === 'APPROVED' ? t('partApproved') : t('partRejected')}
                </span>
              </small>
              {role === 'customer' && p.status === 'PENDING' && ['IN_PROGRESS', 'COMPLETION_PENDING'].includes(b.status) && (
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn" style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }} onClick={() => act(() => api.post(`/bookings/${b._id}/extra-parts/${p._id}/decision`, { decision: 'approve' }))}>{t('approve')}</button>
                  <button type="button" className="btn ghost" style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }} onClick={() => act(() => api.post(`/bookings/${b._id}/extra-parts/${p._id}/decision`, { decision: 'reject' }))}>{t('reject')}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {role === 'professional' && ['IN_PROGRESS', 'COMPLETION_PENDING'].includes(b.status) && b.paymentStatus === 'UNPAID' && (
        <ExtraPartForm b={b} reload={reload} />
      )}
      {role === 'professional' && b.status === 'IN_PROGRESS' && <button className="btn" onClick={() => act(() => api.post(`/bookings/${b._id}/ready`))}>{t('markWorkFinished')}</button>}
      {role === 'professional' && b.status === 'COMPLETION_PENDING' && <small>Ask the customer to confirm the work and read out the completion OTP.</small>}

      {b.status === 'COMPLETED' && <span className={`badge ${b.paymentStatus === 'UNPAID' ? 'pending' : ''}`}>Payment: {b.paymentStatus}</span>}
      {role === 'customer' && b.status === 'COMPLETED' && b.paymentStatus === 'UNPAID' && <button className="btn" onClick={pay}>{t('pay')} ₹{b.amountPaise / 100}</button>}
      {role === 'customer' && b.status === 'COMPLETED' && b.paymentStatus === 'PAID' && <button className="btn ghost" onClick={refund}>{t('requestRefund')}</button>}
      {role === 'customer' && b.status === 'COMPLETED' && !b.reviewed && <ReviewBox b={b} reload={reload} />}
      {role === 'customer' && b.reviewed && <span className="badge">Reviewed</span>}
      {b.status !== 'CANCELLED' && (b.complaintStatus ? <small>Your complaint: {b.complaintStatus.replace('_', ' ').toLowerCase()}</small> : <ComplaintBox b={b} reload={reload} />)}
      {b.status === 'CONFIRMED' && <button className="btn ghost" onClick={cancel}>{t('cancelBooking')}</button>}
      {msg.t && <p className={msg.ok ? 'ok' : 'error'} role="alert">{msg.t}</p>}
    </div>
  );
}

export default function Bookings() {
  const { user } = useAuth();
  const { t } = useLang();
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api.get('/bookings/mine').then((r) => setItems(r.data.data.items)).catch((e) => setMsg(errorText(e)));
  useEffect(() => { load(); }, []);
  return (
    <main className="wrap">
      <h1>{t('bookings')}</h1>
      {msg && <p className="error" role="alert">{msg}</p>}
      {items?.length === 0 && <p>{t('noBookingsYet')}</p>}
      <div className="grid">{items?.map((b) => <BookingCard key={b._id} b={b} role={user.role} reload={load} />)}</div>
    </main>
  );
}
