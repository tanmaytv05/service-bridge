import { useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

function QuoteForm({ requestId, onDone }) {
  const { t } = useLang();
  const [f, setF] = useState({ price: '', etaMinutes: '', message: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function send(e) {
    e.preventDefault(); setErr('');
    try { await api.post('/quotations', { requestId, price: f.price, ...(f.etaMinutes !== '' && { etaMinutes: f.etaMinutes }), message: f.message }); onDone(); }
    catch (x) { setErr(errorText(x)); }
  }
  return (
    <form onSubmit={send} style={{ display: 'grid', gap: 8 }}>
      <label>{t('priceInr')}<input type="number" min="1" value={f.price} onChange={set('price')} required /></label>
      <label>{t('arrivalMinutes')}<input type="number" min="0" value={f.etaMinutes} onChange={set('etaMinutes')} /></label>
      <label>{t('messageOptional')}<input value={f.message} onChange={set('message')} maxLength={300} /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn">{t('sendQuotation')}</button>
    </form>
  );
}

export default function ProfessionalRequests() {
  const { t } = useLang();
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api.get('/service-requests/eligible').then((r) => setItems(r.data.data.items)).catch((e) => { setItems([]); setMsg(errorText(e)); });
  useEffect(() => { load(); }, []);
  return (
    <main className="wrap">
      <h1>{t('requestsNearYou')}</h1>
      {msg && <p className="error" role="alert">{msg}</p>}
      {items?.length === 0 && !msg && <p>{t('noOpenRequests')}</p>}
      <div className="grid">
        {items?.map((i) => (
          <div className="card" key={i.id}>
            <strong>{i.category}</strong> {i.urgency !== 'normal' && <span className="badge rejected">{i.urgency}</span>}
            <span>{i.description}</span>
            {i.photoData && <img src={i.photoData} alt="Customer issue" style={{ width: '100%', maxHeight: 240, objectFit: 'contain', background: '#f3f6f4', borderRadius: 10, border: '1px solid var(--bd)', margin: '6px 0' }} />}
            <small>{i.preferredDate} {i.preferredTime} · {i.distanceKm} km away</small>
            {i.myQuotation ? <span className="badge">You quoted ₹{i.myQuotation.price} ({i.myQuotation.status})</span> : <QuoteForm requestId={i.id} onDone={load} />}
          </div>
        ))}
      </div>
    </main>
  );
}
