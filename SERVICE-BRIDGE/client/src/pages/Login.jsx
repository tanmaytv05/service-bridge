import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { api, errorText } from '../api.js';
import { showOtpPopup } from '../utils/otpPopup.js';
import Brand from '../Brand.jsx';

const dashboardPath = (role) => (role === 'district_manager' ? '/manager/dashboard' : `/${role}/dashboard`);

export default function Login({ portal = 'customer' }) {
  const { login, verifyEmailOtp, requestLoginOtp, verifyLoginOtp } = useAuth();
  const { t } = useLang();

  const PORTAL_META = {
    customer: {
      eyebrow: t('customerPortal'),
      chip: t('customerRoleTag'),
      title: t('customerLoginBtn'),
      introTitle: t('custIntroTitle'),
      introSub: t('custIntroSub'),
      points: [t('custPt1'), t('custPt2')],
      sub: t('custLoginSub'),
      introClass: '',
      showRegister: true,
      registerLink: '/register?role=customer',
      registerText: t('newCustCreate'),
    },
    professional: {
      eyebrow: t('proPortal'),
      chip: t('proRoleTag'),
      title: t('proLoginBtn'),
      introTitle: t('proIntroTitle'),
      introSub: t('proIntroSub'),
      points: [t('proPt1'), t('proPt2')],
      sub: t('proLoginSub'),
      introClass: 'auth-intro-professional',
      showRegister: true,
      registerLink: '/register?role=professional',
      registerText: t('newProApply'),
    },
    manager: {
      eyebrow: t('internalOps'),
      chip: t('opsPortal'),
      title: t('managerLogin'),
      introTitle: t('managerIntroTitle'),
      introSub: t('managerIntroSub'),
      points: [t('managerPt1'), t('managerPt2')],
      sub: t('managerLoginSub'),
      introClass: 'auth-intro-manager',
      showRegister: false,
      isInternal: true,
    },
    admin: {
      eyebrow: t('internalAdmin'),
      chip: t('adminPortal'),
      title: t('adminLogin'),
      introTitle: t('adminIntroTitle'),
      introSub: t('adminIntroSub'),
      points: [t('adminPt1'), t('adminPt2')],
      sub: t('adminLoginSub'),
      introClass: 'auth-intro-admin',
      showRegister: false,
      isInternal: true,
    },
  };
  const meta = PORTAL_META[portal] || PORTAL_META.customer;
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
  const [wrongOtpOnce, setWrongOtpOnce] = useState(false);
  const [resendSec, setResendSec] = useState(0);

  useEffect(() => {
    if (resendSec <= 0) return undefined;
    const id = setTimeout(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendSec]);

  const startResendAfterWrongOtp = () => {
    if (!wrongOtpOnce) {
      setWrongOtpOnce(true);
      setResendSec(60);
    }
  };

  const trimmed = identifier.trim();
  const isPhoneInput = /^\d+$/.test(trimmed);
  const isValidPhone = /^[6-9]\d{9}$/.test(trimmed);
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);

  function onIdentifierChange(e) {
    setIdentifier(e.target.value);
    setOtpSent(false);
    setResetOtpSent(false);
    setOtp('');
    setWrongOtpOnce(false);
    setResendSec(0);
    setInfo('');
    setError('');
  }

  async function handleResendOtp() {
    if (busy || resendSec > 0) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (resetMode && resetOtpSent) {
        const r = await api.post('/auth/forgot-password', { email: trimmed });
        const d = r.data.data;
        setOtp('');
        setWrongOtpOnce(false);
        if (d.delivery === 'email') setInfo('Reset OTP resent to your email address.');
        else { setInfo('Reset OTP resent. Check your notification.'); showOtpPopup(d.devOtp); }
      } else if (isPhoneInput && otpSent) {
        const data = await requestLoginOtp(trimmed, portal);
        setOtp('');
        setWrongOtpOnce(false);
        if (data.delivery === 'sms') setInfo('OTP resent via SMS to your mobile number.');
        else if (data.delivery === 'email') setInfo('OTP resent to your registered email address.');
        else { setInfo('OTP resent. Check your notification.'); showOtpPopup(data.devOtp); }
      } else if (otpSent) {
        const data = await login({ email: trimmed, password, portal });
        setOtp('');
        setWrongOtpOnce(false);
        setInfo(data.delivery === 'email' ? 'OTP resent to your email address.' : 'OTP resent. Check your notification.');
        if (data.devOtp) showOtpPopup(data.devOtp);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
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
        if (resetOtpSent) startResendAfterWrongOtp();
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
        if (otpSent) startResendAfterWrongOtp();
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
      if (otpSent) startResendAfterWrongOtp();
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
          {meta.isInternal ? t('backToSb') : t('backToRoleSelect')}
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
            placeholder={resetMode ? 'you@example.com' : t('emailOrMobilePlaceholder')}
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
          <div style={{ display: 'grid', gap: 6 }}>
            <label>{isPhoneInput && !resetMode ? t('smsOtp6') : t('emailOtp6')}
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
            {wrongOtpOnce && (
              <button
                type="button"
                className="btn ghost"
                disabled={busy || resendSec > 0}
                onClick={handleResendOtp}
                style={{ justifySelf: 'start', minHeight: 34, padding: '4px 12px', fontSize: 13 }}
              >
                {resendSec > 0 ? `${t('resendOtpIn')} ${resendSec}s` : t('resendOtp')}
              </button>
            )}
          </div>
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
            <small>{t('pwdHint')}</small>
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
            {t('authorizedStaffOnly')}
          </p>
        )}
      </form>
    </main>
  );
}
