import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

export default function Notifications() {
  const { t } = useLang();
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api.get('/notifications').then(async (r) => {
      setItems(r.data.data.items);
      await api.post('/notifications/read-all');
      window.dispatchEvent(new Event('notif-read'));
    }).catch((e) => setMsg(errorText(e)));
  }, []);

  async function deleteOne(id) {
    setMsg('');
    try {
      await api.delete(`/notifications/${id}`);
      setItems((prev) => (prev || []).filter((x) => x._id !== id));
    } catch (e) { setMsg(errorText(e)); }
  }

  async function clearAll() {
    setMsg('');
    try {
      await api.delete('/notifications');
      setItems([]);
      window.dispatchEvent(new Event('notif-read'));
    } catch (e) { setMsg(errorText(e)); }
  }

  return (
    <main className="wrap narrow">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>{t('notifications')}</h1>
        {items?.length > 0 && (
          <button type="button" className="btn ghost" onClick={clearAll}>
            {t('clearAll')}
          </button>
        )}
      </div>
      {msg && <p className="error">{msg}</p>}
      {items?.length === 0 && <p>{t('nothingYet')}</p>}
      <div style={{ display: 'grid', gap: 10 }}>
        {items?.map((n) => (
          <div className="card" key={n._id} style={n.readAt ? {} : { borderLeft: '4px solid var(--g)' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'nowrap' }}>
              <strong>{n.title}</strong>
              <button
                type="button"
                className="btn ghost"
                onClick={() => deleteOne(n._id)}
                aria-label={t('deleteDoc')}
                style={{ minHeight: 30, padding: '2px 9px', fontSize: 12, flexShrink: 0 }}
              >
                ✕
              </button>
            </div>
            {n.body && <span>{n.body}</span>}
            {(() => {
              const gpsMatch = String(n.body || '').match(/GPS:\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
              const targetLink = (n.title?.toUpperCase().includes('SOS') && n.link === '/admin') ? '/admin/complaints' : n.link;
              return (
                <small>
                  {new Date(n.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}
                  {targetLink && <> · <Link to={targetLink}>{t('openLink')}</Link></>}
                  {gpsMatch && <> · <a href={`https://maps.google.com/?q=${gpsMatch[1]},${gpsMatch[2]}`} target="_blank" rel="noreferrer" style={{ color: '#b42318', fontWeight: 700 }}>View GPS on Map ↗</a></>}
                </small>
              );
            })()}
          </div>
        ))}
      </div>
    </main>
  );
}
