import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { api, errorText } from '../api.js';
import { showOtpPopup } from '../utils/otpPopup.js';
import Brand from '../Brand.jsx';

const PORTAL_META = {
  customer: {
    eyebrow: 'Customer Portal',
    chip: 'Homeowners & Residents',
    title: 'Customer Login',
    introTitle: 'Local help, minutes away.',
    introSub: 'Find verified professionals, compare quotations, and confirm every visit with a secure OTP.',
    points: ['✓ Compare nearby quotes', '✓ Start/End OTP & SOS safety'],
    sub: 'Sign in with your registered email or mobile number.',
    introClass: '',
    showRegister: true,
    registerLink: '/register?role=customer',
    registerText: 'New customer? Create an account',
  },
  professional: {
    eyebrow: 'Professional Portal',
    chip: 'Technicians & Partners',
    title: 'Professional Login',
    introTitle: 'Grow your local service business.',
    introSub: 'Browse nearby requests in your city, send quotes, and track your earnings securely.',
    points: ['✓ Direct city requests', '✓ Unverified pros stay restricted until approved'],
    sub: 'Sign in with your registered mobile number or email.',
    introClass: 'auth-intro-professional',
    showRegister: true,
    registerLink: '/register?role=professional',
    registerText: 'New technician? Apply as a Professional',
  },
  manager: {
    eyebrow: 'Internal Operations',
    chip: 'Operations Portal',
    title: 'Manager Login',
    introTitle: 'District Operations Portal.',
    introSub: 'Sign in with your authorized manager account to manage verification and support.',
    points: ['✓ District-scoped operations', '✓ Authorized internal access'],
    sub: 'Sign in with your authorized manager credentials.',
    introClass: 'auth-intro-manager',
    showRegister: false,
    isInternal: true,
  },
  admin: {
    eyebrow: 'Internal Administration',
    chip: 'Administration Portal',
    title: 'Admin Login',
    introTitle: 'Platform Administration.',
    introSub: 'Sign in with your authorized administrator account to manage platform operations.',
    points: ['✓ Platform-wide governance', '✓ Protected 2-step verification'],
    sub: 'Sign in with your authorized administrator credentials.',
    introClass: 'auth-intro-admin',
    showRegister: false,
    isInternal: true,
  },
};

const dashboardPath = (role) => (role === 'district_manager' ? '/manager/dashboard' : `/${role}/dashboard`);

export default function Login({ portal = 'customer' }) {
  const meta = PORTAL_META[portal] || PORTAL_META.customer;
  const { login, verifyEmailOtp, requestLoginOtp, verifyLoginOtp } = useAuth();
  const { t } = useLang();
  const nav = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const trimmed = identifier.trim();
  const isPhoneInput = /^\d+$/.test(trimmed);
  const isValidPhone = /^[6-9]\d{9}$/.test(trimmed);
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);

  function onIdentifierChange(e) {
    setIdentifier(e.target.value);
    setOtpSent(false);
    setResetOtpSent(false);
    setOtp('');
    setInfo('');
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');

    if (resetMode) {
      if (!isValidEmail) {
        setError('Enter a valid email address.');
        return;
      }
      setBusy(true);
      try {
        if (!resetOtpSent) {
          const r = await api.post('/auth/forgot-password', { email: trimmed });
          const d = r.data.data;
          setResetOtpSent(true);
          if (d.delivery === 'email') setInfo('Reset OTP sent to your email address.');
          else if (d.delivery === 'email+echo') { setInfo('Reset OTP sent. Check your notification.'); showOtpPopup(d.devOtp); }
          else { setInfo('Reset OTP sent. Check your notification.'); showOtpPopup(d.devOtp); }
        } else {
          const r = await api.post('/auth/reset-password', { email: trimmed, otp, newPassword });
          setResetMode(false);
          setResetOtpSent(false);
          setOtp('');
          setNewPassword('');
          setPassword('');
          setInfo(r.data.message || 'Password updated. You can now log in.');
        }
      } catch (err) {
        setError(errorText(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isPhoneInput) {
      if (!isValidPhone) {
        setError('Enter a valid 10-digit mobile number starting with 6-9.');
        return;
      }
      setBusy(true);
      try {
        if (!otpSent) {
          const data = await requestLoginOtp(trimmed, portal);
          setOtpSent(true);
          if (data.delivery === 'sms') setInfo('OTP sent via SMS to your mobile number.');
          else if (data.delivery === 'email') setInfo('OTP sent to your registered email address.');
          else if (data.delivery === 'email+echo') { setInfo('OTP sent. Check your notification.'); showOtpPopup(data.devOtp); }
          else { setInfo('OTP sent. Check your notification.'); showOtpPopup(data.devOtp); }
        } else {
          const u = await verifyLoginOtp({ phone: trimmed, otp, portal });
          nav(dashboardPath(u.role));
        }
      } catch (err) {
        setError(errorText(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!isValidEmail) {
      setError('Enter a valid email address or 10-digit mobile number.');
      return;
    }

    setBusy(true);
    try {
      if (!otpSent) {
        const data = await login({ email: trimmed, password, portal });
        setOtpSent(true);
        setInfo(data.delivery === 'email' ? 'OTP sent to your email address.' : 'OTP sent. Check your notification.');
        if (data.devOtp) showOtpPopup(data.devOtp);
      } else {
        const u = await verifyEmailOtp({ email: trimmed, otp, portal });
        nav(dashboardPath(u.role));
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className={`auth-intro ${meta.introClass}`}>
        <Brand light />
        <span className="auth-chip">{meta.chip}</span>
        <h1>{meta.introTitle}</h1>
        <p>{meta.introSub}</p>
        <div className="auth-points">{meta.points.map((pt) => <span key={pt}>{pt}</span>)}</div>
        <span className="auth-decoration auth-decoration-one" aria-hidden="true" />
        <span className="auth-decoration auth-decoration-two" aria-hidden="true" />
      </section>
      <form className="card auth-form" onSubmit={handleSubmit}>
        <Link to={meta.isInternal ? '/' : '/login'} className="auth-back-link">
          {meta.isInternal ? '← Back to ServiceBridge' : '← Back to role selection'}
        </Link>
        <div className="auth-heading">
          <span className="eyebrow">{meta.eyebrow}</span>
          <h2>{resetMode ? t('resetPassword') : meta.title}</h2>
          <p>{resetMode ? t('forgotPasswordSub') : meta.sub}</p>
        </div>
        <label>{resetMode ? t('emailAddress') : t('emailOrMobile')}
          <input
            type={resetMode ? 'email' : 'text'}
            value={identifier}
            onChange={onIdentifierChange}
            placeholder={resetMode ? 'you@example.com' : 'you@example.com or 10-digit mobile'}
            autoComplete="username"
            required
          />
        </label>
        {!resetMode && !isPhoneInput && !otpSent && (
          <>
            <label>{t('password')}
              <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn ghost" onClick={() => setShowPwd((v) => !v)} style={{ flexShrink: 0, padding: '0 12px', fontSize: 13 }}>
                  {showPwd ? t('hidePwd') : t('showPwd')}
                </button>
              </div>
            </label>
            <div style={{ textAlign: 'right', marginTop: -6 }}>
              <button
                type="button"
                onClick={() => {
                  setResetMode(true);
                  setResetOtpSent(false);
                  setOtp('');
                  setInfo('');
                  setError('');
                }}
                style={{ background: 'none', border: 0, padding: 0, color: 'var(--g)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
              >
                {t('forgotPassword')}
              </button>
            </div>
          </>
        )}
        {(otpSent || resetOtpSent) && (
          <label>{isPhoneInput && !resetMode ? '6-digit SMS OTP' : '6-digit Email OTP'}
            <input
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]{6}"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              autoComplete="one-time-code"
              required
            />
          </label>
        )}
        {resetMode && resetOtpSent && (
          <label>{t('newPassword')}
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
                style={{ flex: 1 }}
              />
              <button type="button" className="btn ghost" onClick={() => setShowPwd((v) => !v)} style={{ flexShrink: 0, padding: '0 12px', fontSize: 13 }}>
                {showPwd ? t('hidePwd') : t('showPwd')}
              </button>
            </div>
            <small>At least 8 characters with a letter and a number.</small>
          </label>
        )}
        {info && <p className="ok" role="status">{info}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn auth-submit" disabled={busy}>
          {busy ? '…' : resetMode
            ? (resetOtpSent ? t('resetPassword') : t('sendResetOtp'))
            : (otpSent ? t('verifyLogin') : (isPhoneInput ? t('sendSmsOtp') : t('continueBtn')))}
        </button>
        {resetMode && (
          <button
            type="button"
            className="btn ghost"
            style={{ width: '100%' }}
            onClick={() => {
              setResetMode(false);
              setResetOtpSent(false);
              setOtp('');
              setNewPassword('');
              setError('');
              setInfo('');
            }}
          >
            {t('backToLogin')}
          </button>
        )}
        {meta.showRegister ? (
          <p className="auth-switch">
            <Link to={meta.registerLink}>{meta.registerText}</Link>
          </p>
        ) : (
          <p className="auth-switch" style={{ fontSize: 12 }}>
            Authorized staff only. No public registration.
          </p>
        )}
      </form>
    </main>
  );
}
