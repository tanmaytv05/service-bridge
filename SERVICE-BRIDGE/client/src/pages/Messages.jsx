import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { showAlertPopup } from '../utils/otpPopup.js';
import '../phase2.css';

export default function Messages() {
  const { user } = useAuth();
  const { t } = useLang();
  const isInternal = user?.role === 'admin' || user?.role === 'district_manager';
  const roleLabelMap = {
    admin: t('roleSuperAdmin'),
    district_manager: t('roleDistrictManager'),
    professional: t('professional'),
  };
  const roleLabel = (r) => (!isInternal && (r === 'admin' || r === 'district_manager') ? t('sbSupport') : roleLabelMap[r] || r);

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
    if (!window.confirm(t('confirmDeleteAllChat'))) return;
    try {
      await api.delete('/messages');
      setItems([]);
      setMsg({ t: t('deleteAllChat'), ok: true });
    } catch (err) {
      setMsg({ t: errorText(err), ok: false });
    }
  }

  return (
    <main className="wrap">
      <Link to="/dashboard">{t('backToDashboard')}</Link>
      <h1>{t('commBox')}</h1>
      <p style={{ color: 'var(--mut)', marginTop: 4 }}>
        {isInternal ? t('commBoxSubAdmin') : t('commBoxSubSupport')}
      </p>

      <section className="card" style={{ marginBottom: 20 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{t('sendAMessage')}</h2>
          {isInternal && contacts.length > 1 && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => setMultiMode((v) => !v)}
            >
              {multiMode ? t('switchSingleBroadcast') : t('selectSpecificRecipients')}
            </button>
          )}
        </div>
        {msg.t && <p className={msg.ok ? 'success' : 'error'} role="alert">{msg.t}</p>}
        {contacts.length === 0 && broadcasts.length === 0 ? (
          <p style={{ color: 'var(--mut)' }}>{t('noContactsAvailable')}</p>
        ) : (
          <form onSubmit={send} style={{ display: 'grid', gap: 10 }}>
            {multiMode ? (
              <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 12, border: '1px solid var(--bd)', background: 'var(--sf)' }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{t('selectRecipients')} ({selectedIds.length} {t('selectedCount')})</strong>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn ghost"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setSelectedIds(filteredContacts.map((c) => c._id))}
                    >
                      {t('selectVisible')}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setSelectedIds([])}
                    >
                      {t('clear')}
                    </button>
                  </div>
                </div>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('filterContactsPlaceholder')}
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
                  {filteredContacts.length === 0 && <small style={{ color: 'var(--mut)' }}>{t('noMatchingContacts')}</small>}
                </div>
              </div>
            ) : (
              <label>
                {t('recipient')}
                <select value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required>
                  {broadcasts.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                  {contacts.map((c) => (
                    <option key={c._id} value={c._id}>
                      {isInternal ? c.name : t('sbSupport')} ({roleLabel(c.role)}{isInternal && (c.managedDistrict || c.city) ? ` · ${c.managedDistrict || c.city}` : ''})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t('message')}
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                minLength={1}
                maxLength={1000}
                required
                placeholder={t('typeMessagePlaceholder')}
              />
            </label>
            <button type="submit" className="btn" disabled={busy || (multiMode ? selectedIds.length === 0 : !recipientId)}>
              {busy ? t('sending') : multiMode ? `${t('sendToSelected')} (${selectedIds.length})` : t('sendMessage')}
            </button>
          </form>
        )}
      </section>

      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>{t('messages')}</h2>
        {items.length > 0 && (
          <button type="button" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }} onClick={clearAll}>
            {t('deleteAllChat')}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p style={{ color: 'var(--mut)' }}>{t('noMessagesYet')}</p>
      ) : (
        <div className="grid">
          {items.map((m) => {
            const isMine = String(m.senderId?._id || m.senderId) === String(user?.id);
            const peer = isMine ? m.recipientId : m.senderId;
            return (
              <div className="card" key={m._id} style={{ borderLeft: `4px solid ${isMine ? 'var(--g)' : '#0284c7'}` }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    {isMine ? `${t('toLabel')}: ${isInternal ? (peer?.name || t('unnamedAccount')) : roleLabel(peer?.role)}` : `${t('fromLabel')}: ${isInternal ? (peer?.name || t('unnamedAccount')) : roleLabel(peer?.role)}`}{' '}
                    <small style={{ color: 'var(--mut)' }}>({roleLabel(peer?.role)})</small>
                  </strong>
                  <small style={{ color: 'var(--mut)' }}>{new Date(m.createdAt).toLocaleString()}</small>
                </div>
                {m.isBroadcast && <small style={{ color: 'var(--g)', fontWeight: 600 }}>{t('groupBroadcastMsg')}</small>}
                <p style={{ margin: '6px 0' }}>{m.body}</p>
                <div className="row" style={{ gap: 8 }}>
                  {!isMine && peer?._id && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => { setMultiMode(false); setRecipientId(peer._id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    >
                      {t('reply')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn ghost"
                    style={{ color: '#b42318', borderColor: '#f5c2c0' }}
                    onClick={() => deleteOne(m._id)}
                  >
                    {t('deleteBtn')}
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
