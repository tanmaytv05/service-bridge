import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { errorText } from '../api.js';
import { CITIES } from '../cities.js';
import { getBrowserDistrict } from '../utils/districtLocation.js';
import Brand from '../Brand.jsx';

export default function Register() {
  const { register } = useAuth();
  const { t } = useLang();
  const nav = useNavigate();
  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '',
    role: new URLSearchParams(window.location.search).get('role') === 'professional' ? 'professional' : 'customer',
    city: 'Shivamogga', acceptedTerms: false,
    referralCode: new URLSearchParams(window.location.search).get('ref')?.toUpperCase() || '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [detectedCity, setDetectedCity] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' })
        .then((p) => {
          if (p.state === 'granted') {
            getBrowserDistrict().then((d) => {
              if (d) {
                setDetectedCity(d);
                setForm((prev) => ({ ...prev, city: d }));
              }
            });
          }
        })
        .catch(() => {});
    }
  }, []);

  async function detectDistrict() {
    setLocBusy(true);
    const d = await getBrowserDistrict();
    if (d) {
      setDetectedCity(d);
      setForm((prev) => ({ ...prev, city: d }));
      setError('');
    } else setError('Could not detect district automatically. Enter or pick your city.');
    setLocBusy(false);
  }

  async function submit(e) {
    e.preventDefault();
    if (form.role === 'professional' && detectedCity && form.city.trim().toLowerCase() !== detectedCity.toLowerCase()) {
      setError(`Your live location is ${detectedCity}, which does not match "${form.city}". Please select your correct city (${detectedCity}).`);
      return;
    }
    setError(''); setBusy(true);
    try {
      const payload = { ...form };
      if (payload.role !== 'customer') delete payload.referralCode;
      const u = await register(payload);
      nav(`/${u.role}/dashboard`);
    }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return (
    <main className="auth-shell auth-shell-register">
      <section className="auth-intro">
        <Brand light />
        <span className="auth-chip">Join your local service community</span>
        <h1>Good work starts with a connection.</h1>
        <p>Create an account to find help for your home or apply to offer services in your city.</p>
        <div className="auth-points"><span>✓ Choose your account type</span><span>✓ Get started in a few steps</span></div>
        <span className="auth-decoration auth-decoration-one" aria-hidden="true" />
        <span className="auth-decoration auth-decoration-two" aria-hidden="true" />
      </section>
      <form className="card auth-form" onSubmit={submit}>
        <div className="auth-heading">
          <span className="eyebrow">ServiceBridge</span>
          <h2>{t('signupTitle')}</h2>
          <p>{t('signupSub')}</p>
        </div>
        <label>{t('iAmA')}
          <select value={form.role} onChange={set('role')}>
            <option value="customer">{t('customerRole')}</option>
            <option value="professional">{t('proRole')}</option>
          </select>
        </label>
        <label>{t('fullName')}<input value={form.name} onChange={set('name')} autoComplete="name" required /></label>
        <label>{t('emailAddress')}<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></label>
        <label>{t('mobileNumber')}<input inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" title="Enter a valid 10-digit mobile number starting with 6-9" placeholder="10-digit mobile starting with 6-9" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} autoComplete="tel" required /></label>
        <label>{t('city')}
          <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <input
              list="sb-city-list"
              value={form.city}
              onChange={set('city')}
              minLength={2}
              maxLength={60}
              required
              style={{ flex: 1 }}
            />
            <button type="button" className="btn ghost" disabled={locBusy} onClick={detectDistrict} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              {locBusy ? t('searching') : t('useMyLocation')}
            </button>
          </div>
          <datalist id="sb-city-list">
            {Object.keys(CITIES).map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        {form.role === 'customer' && <label>{t('referFriend')} (optional)<input value={form.referralCode} onChange={set('referralCode')} autoCapitalize="characters" maxLength={16} placeholder="Code" /></label>}
        <label>{t('password')}
          <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <input type={showPwd ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete="new-password" minLength={8} required style={{ flex: 1 }} />
            <button type="button" className="btn ghost" onClick={() => setShowPwd((v) => !v)} style={{ flexShrink: 0, padding: '0 12px', fontSize: 13 }}>
              {showPwd ? t('hidePwd') : t('showPwd')}
            </button>
          </div>
        </label>
        <small>Use at least 8 characters, including a letter and a number.</small>
        <div className="row" style={{ alignItems: 'flex-start', gap: 9, flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={form.acceptedTerms} onChange={(e) => setForm({ ...form, acceptedTerms: e.target.checked })} required aria-label="Agree to Terms and Conditions" style={{ width: 18, minHeight: 18, marginTop: 3 }} />
          <span>{t('agreeTerms')} (<Link to="/terms" target="_blank" rel="noreferrer">{t('terms')}</Link>)</span>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn auth-submit" disabled={busy}>{busy ? '…' : t('createAccount')}</button>
        <p className="auth-switch">{t('alreadyHaveAccount')} <Link to="/login">{t('login')}</Link></p>
      </form>
    </main>
  );
}
