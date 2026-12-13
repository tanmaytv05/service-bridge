import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { CITIES } from '../cities.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

export default function AdminDistrictManagers() {
  const { t } = useLang();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '', managedDistrict: 'Shivamogga', password: '' });
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/admin/district-managers').then((r) => setItems(r.data.data.items)).catch((e) => setMsg({ type: 'error', text: errorText(e) }));
  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: '', text: '' });
    try {
      await api.post('/admin/district-managers', form);
      setForm({ name: '', email: '', phone: '', managedDistrict: 'Shivamogga', password: '' });
      await load();
      setMsg({ type: 'ok', text: t('managerAddedOk') });
    } catch (err) {
      setMsg({ type: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id, name) {
    if (!window.confirm(`Remove district manager ${name}?`)) return;
    setMsg({ type: '', text: '' });
    try {
      await api.delete(`/admin/district-managers/${id}`);
      await load();
      setMsg({ type: 'ok', text: t('managerRemovedOk') });
    } catch (err) {
      setMsg({ type: 'error', text: errorText(err) });
    }
  }

  return (
    <main className="wrap">
      <Link to="/admin/dashboard">{t('backToAdmin')}</Link>
      <h1 style={{ marginTop: 10 }}>{t('districtManagersTitle')}</h1>
      <p style={{ color: 'var(--mut)' }}>{t('districtManagersSub')}</p>
      {msg.text && <p className={msg.type === 'error' ? 'error' : 'ok'} role="alert">{msg.text}</p>}

      <section className="split" style={{ alignItems: 'start', marginTop: 12 }}>
        <form className="card" onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0 }}>{t('appointManager')}</h2>
          <label>{t('fullName')}<input value={form.name} onChange={set('name')} required minLength={2} maxLength={80} /></label>
          <label>{t('emailAddress')}<input type="email" value={form.email} onChange={set('email')} required /></label>
          <label>{t('mobileNumber')}<input inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} required /></label>
          <label>{t('assignedDistrict')}
            <input list="dm-city-list" value={form.managedDistrict} onChange={set('managedDistrict')} required minLength={2} maxLength={60} />
            <datalist id="dm-city-list">
              {Object.keys(CITIES).map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label>{t('password')}<input type="password" value={form.password} onChange={set('password')} required minLength={8} /><small>At least 8 characters with a letter and a number.</small></label>
          <button className="btn" disabled={busy}>{busy ? t('adding') : t('appointManager')}</button>
        </form>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{t('activeManagers')} ({items.length})</h2>
          {items.length === 0 ? <p>{t('noManagersYet')}</p> : (
            <div style={{ display: 'grid', gap: 10 }}>
              {items.map((m) => (
                <div key={m._id} style={{ padding: 10, borderRadius: 10, background: 'var(--sf)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{m.name}</strong> <span className="pill">{m.managedDistrict}</span>
                    <br />
                    <small>{m.email} · {m.phone}</small>
                  </div>
                  <button type="button" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }} onClick={() => remove(m._id, m.name)}>
                    {t('removeManager')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
