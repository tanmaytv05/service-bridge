import { useEffect, useMemo, useState } from 'react';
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
  const [multiMode, setMultiMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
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

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.name} ${c.role} ${c.city || ''} ${c.managedDistrict || ''}`.toLowerCase().includes(q));
  }, [contacts, search]);

  const toggleContact = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  async function send(e) {
    e.preventDefault();
    if (!body.trim()) return;
    if (multiMode && selectedIds.length === 0) return;
    if (!multiMode && !recipientId) return;

    setBusy(true);
    setMsg({ t: '', ok: true });
    try {
      const payload = multiMode ? { recipientIds: selectedIds, body } : { recipientId, body };
      const r = await api.post('/messages', payload);
      setBody('');
      if (multiMode) setSelectedIds([]);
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

  async function deleteOne(id) {
    try {
      await api.delete(`/messages/${id}`);
      setItems((prev) => prev.filter((x) => x._id !== id));
    } catch (err) {
      setMsg({ t: errorText(err), ok: false });
    }
  }

  async function clearAll() {
    if (!window.confirm('Delete all your chat messages?')) return;
    try {
      await api.delete('/messages');
      setItems([]);
      setMsg({ t: 'All chat messages deleted.', ok: true });
    } catch (err) {
      setMsg({ t: errorText(err), ok: false });
    }
  }

  return (
    <main className="wrap">
      <Link to="/dashboard">← Back to Dashboard</Link>
      <h1>Communication Box</h1>
      <p style={{ color: 'var(--mut)', marginTop: 4 }}>
        {user?.role === 'admin'
          ? 'Message District Managers individually, select specific managers, or broadcast updates to all.'
          : user?.role === 'district_manager'
            ? `Message professionals in ${user.managedDistrict || 'your district'} (individually, selected checkpoints, or all) or contact Super Admin.`
            : 'Message the ServiceBridge Support & Verification Desk directly.'}
      </p>

      <section className="card" style={{ marginBottom: 20 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Send a Message</h2>
          {isInternal && contacts.length > 1 && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => setMultiMode((v) => !v)}
            >
              {multiMode ? 'Switch to Single / Broadcast' : 'Select Specific Recipients (Checkpoints)'}
            </button>
          )}
        </div>
        {msg.t && <p className={msg.ok ? 'success' : 'error'} role="alert">{msg.t}</p>}
        {contacts.length === 0 && broadcasts.length === 0 ? (
          <p style={{ color: 'var(--mut)' }}>No contacts available right now.</p>
        ) : (
          <form onSubmit={send} style={{ display: 'grid', gap: 10 }}>
            {multiMode ? (
              <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 12, border: '1px solid var(--bd)', background: 'var(--sf)' }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Select Recipients ({selectedIds.length} selected)</strong>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn ghost"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setSelectedIds(filteredContacts.map((c) => c._id))}
                    >
                      Select Visible
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setSelectedIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by name or role..."
                />
                <div style={{ maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 6 }}>
                  {filteredContacts.map((c) => (
                    <label key={c._id} className="checks" style={{ margin: 0, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c._id)}
                        onChange={() => toggleContact(c._id)}
                      />
                      <span>
                        {c.name} <small style={{ color: 'var(--mut)' }}>({roleLabel(c.role)}{c.managedDistrict || c.city ? ` · ${c.managedDistrict || c.city}` : ''})</small>
                      </span>
                    </label>
                  ))}
                  {filteredContacts.length === 0 && <small style={{ color: 'var(--mut)' }}>No matching contacts.</small>}
                </div>
              </div>
            ) : (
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
            )}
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
            <button type="submit" className="btn" disabled={busy || (multiMode ? selectedIds.length === 0 : !recipientId)}>
              {busy ? 'Sending…' : multiMode ? `Send to ${selectedIds.length} Selected` : 'Send Message'}
            </button>
          </form>
        )}
      </section>

      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Messages</h2>
        {items.length > 0 && (
          <button type="button" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }} onClick={clearAll}>
            Delete All Chat
          </button>
        )}
      </div>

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
                {m.isBroadcast && <small style={{ color: 'var(--g)', fontWeight: 600 }}>Group / Broadcast message</small>}
                <p style={{ margin: '6px 0' }}>{m.body}</p>
                <div className="row" style={{ gap: 8 }}>
                  {!isMine && peer?._id && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => { setMultiMode(false); setRecipientId(peer._id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    >
                      Reply
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn ghost"
                    style={{ color: '#b42318', borderColor: '#f5c2c0' }}
                    onClick={() => deleteOne(m._id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
