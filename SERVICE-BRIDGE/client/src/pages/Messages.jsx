import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { showAlertPopup } from '../utils/otpPopup.js';
import '../phase2.css';

const ROLE_LABEL = {
  admin: 'Super Admin',
  district_manager: 'District Manager',
  professional: 'Professional',
};

export default function Messages() {
  const { user } = useAuth();
  const isInternal = user?.role === 'admin' || user?.role === 'district_manager';
  const roleLabel = (r) => (!isInternal && (r === 'admin' || r === 'district_manager') ? 'ServiceBridge Support' : ROLE_LABEL[r] || r);
  const [contacts, setContacts] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [items, setItems] = useState([]);
  const [recipientId, setRecipientId] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ t: '', ok: true });

  const load = async () => {
    try {
      const [cRes, mRes] = await Promise.all([api.get('/messages/contacts'), api.get('/messages')]);
      const c = cRes.data.data.contacts || [];
      const b = cRes.data.data.broadcasts || [];
      setContacts(c);
      setBroadcasts(b);
      setItems(mRes.data.data.items || []);
      if (!recipientId) {
        if (b.length > 0) setRecipientId(b[0].id);
        else if (c.length > 0) setRecipientId(c[0]._id);
      }
    } catch (e) {
      setMsg({ t: errorText(e), ok: false });
    }
  };

  useEffect(() => {
    load();
  }, []);

  async function send(e) {
    e.preventDefault();
    if (!recipientId || !body.trim()) return;
    setBusy(true);
    setMsg({ t: '', ok: true });
    try {
      const r = await api.post('/messages', { recipientId, body });
      setBody('');
      const text = `Message sent to ${r.data.data.sentCount} recipient(s).`;
      setMsg({ t: text, ok: true });
      showAlertPopup(text, 'Message Sent', false);
      await load();
    } catch (err) {
      const errText = errorText(err);
      setMsg({ t: errText, ok: false });
      showAlertPopup(errText, 'Message Failed', true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap">
      <Link to="/dashboard">← Back to Dashboard</Link>
      <h1>Communication Box</h1>
      <p style={{ color: 'var(--mut)', marginTop: 4 }}>
        {user?.role === 'admin'
          ? 'Message District Managers individually or broadcast updates to all managers.'
          : user?.role === 'district_manager'
            ? `Message professionals in ${user.managedDistrict || 'your district'} (individually or all at once) or contact Super Admin.`
            : 'Message the ServiceBridge Support & Verification Desk directly.'}
      </p>

      <section className="card" style={{ marginBottom: 20 }}>
        <h2>Send a Message</h2>
        {msg.t && <p className={msg.ok ? 'success' : 'error'} role="alert">{msg.t}</p>}
        {contacts.length === 0 && broadcasts.length === 0 ? (
          <p style={{ color: 'var(--mut)' }}>No contacts available in your district right now.</p>
        ) : (
          <form onSubmit={send} style={{ display: 'grid', gap: 10 }}>
            <label>
              Recipient
              <select value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required>
                {broadcasts.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
                {contacts.map((c) => (
                  <option key={c._id} value={c._id}>
                    {isInternal ? c.name : 'ServiceBridge Support'} ({roleLabel(c.role)}{isInternal && (c.managedDistrict || c.city) ? ` · ${c.managedDistrict || c.city}` : ''})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Message
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                minLength={1}
                maxLength={1000}
                required
                placeholder="Type your message here..."
              />
            </label>
            <button type="submit" className="btn" disabled={busy || !recipientId}>
              {busy ? 'Sending…' : 'Send Message'}
            </button>
          </form>
        )}
      </section>

      <h2>Messages</h2>
      {items.length === 0 ? (
        <p style={{ color: 'var(--mut)' }}>No messages yet.</p>
      ) : (
        <div className="grid">
          {items.map((m) => {
            const isMine = String(m.senderId?._id || m.senderId) === String(user?.id);
            const peer = isMine ? m.recipientId : m.senderId;
            return (
              <div className="card" key={m._id} style={{ borderLeft: `4px solid ${isMine ? 'var(--g)' : '#0284c7'}` }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    {isMine ? `To: ${isInternal ? (peer?.name || 'User') : roleLabel(peer?.role)}` : `From: ${isInternal ? (peer?.name || 'User') : roleLabel(peer?.role)}`}{' '}
                    <small style={{ color: 'var(--mut)' }}>({roleLabel(peer?.role)})</small>
                  </strong>
                  <small style={{ color: 'var(--mut)' }}>{new Date(m.createdAt).toLocaleString()}</small>
                </div>
                {m.isBroadcast && <small style={{ color: 'var(--g)', fontWeight: 600 }}>Broadcast message</small>}
                <p style={{ margin: '6px 0' }}>{m.body}</p>
                {!isMine && peer?._id && (
                  <button
                    type="button"
                    className="btn ghost"
                    style={{ justifySelf: 'start' }}
                    onClick={() => { setRecipientId(peer._id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  >
                    Reply
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
