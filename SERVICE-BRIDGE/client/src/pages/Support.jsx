import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const CATEGORIES = [
  ['booking_help', 'Booking & Service Help'],
  ['payment_payout', 'Payments, Refunds & Payouts'],
  ['kyc_verification', 'KYC, Documents & Interview'],
  ['safety_sos', 'Doorstep Safety & SOS'],
  ['technical_app', 'App / Login / OTP Issue'],
  ['other', 'Other'],
];

export default function Support() {
  const { user } = useAuth();
  const { t } = useLang();
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState(user?.role === 'professional' ? 'kyc_verification' : 'booking_help');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ t: '', ok: true });

  const load = () => {
    api.get('/support/mine')
      .then((r) => setItems(r.data.data.items || []))
      .catch((e) => setMsg({ t: errorText(e), ok: false }));
  };

  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg({ t: '', ok: true });
    try {
      await api.post('/support', { category, subject, message });
      setSubject('');
      setMessage('');
      setMsg({ t: 'Support ticket submitted. Our District Manager / Admin team will respond soon.', ok: true });
      load();
    } catch (err) {
      setMsg({ t: errorText(err), ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap">
      <Link to="/dashboard">← {t('dashboard')}</Link>
      <h1>{t('customerCare')}</h1>
      <p style={{ color: 'var(--mut)', marginTop: 4 }}>{t('customerCareSub')}</p>

      <div className="grid" style={{ marginBottom: 18 }}>
        <div className="card">
          <strong>Direct Support Desk</strong>
          <small>Email: <a href="mailto:servicebridge57@gmail.com">servicebridge57@gmail.com</a></small>
          <small>Support Hours: 8:00 AM – 9:00 PM IST (Daily)</small>
        </div>
        <div className="card">
          <strong>Emergency Helpline</strong>
          <small>For urgent doorstep safety issues during a visit, use SOS in Bookings or call Police 112.</small>
          <div className="row" style={{ marginTop: 6 }}>
            <a href="tel:112" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }}>Call 112</a>
            <Link to="/bookings" className="btn ghost">{t('bookings')}</Link>
          </div>
        </div>
      </div>

      <section className="card" style={{ marginBottom: 20 }}>
        <h2>Raise a Support Ticket</h2>
        {msg.t && <p className={msg.ok ? 'success' : 'error'} role="alert">{msg.t}</p>}
        <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
          <label>
            Topic
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              minLength={3}
              maxLength={120}
              required
              placeholder={user?.role === 'professional' ? 'e.g. Document review or payout query' : 'e.g. Need help with my booking or payment'}
            />
          </label>
          <label>
            Describe your issue
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              minLength={10}
              maxLength={1000}
              required
              placeholder="Share booking details, city, or the exact issue you faced..."
            />
          </label>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit Ticket'}
          </button>
        </form>
      </section>

      <h2>My Support Tickets</h2>
      {items.length === 0 ? (
        <p style={{ color: 'var(--mut)' }}>No support tickets yet.</p>
      ) : (
        <div className="grid">
          {items.map((tk) => (
            <div className="card" key={tk._id}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{tk.subject}</strong>
                <span className={`badge ${tk.status === 'OPEN' ? 'pending' : tk.status === 'RESOLVED' ? 'approved' : ''}`}>
                  {tk.status.replace('_', ' ')}
                </span>
              </div>
              <small style={{ color: 'var(--mut)' }}>{tk.category.replace('_', ' ')} · {new Date(tk.createdAt).toLocaleString()}</small>
              <p style={{ margin: '6px 0' }}>{tk.message}</p>
              {tk.adminReply && (
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--sf)', borderLeft: '3px solid var(--g)' }}>
                  <small><strong>Support Reply:</strong> {tk.adminReply}</small>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
