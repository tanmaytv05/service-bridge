import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';

export default function InstallAppButton() {
  const { user } = useAuth();
  const { t } = useLang();
  const [installPrompt, setInstallPrompt] = useState(() => window.__sbInstallPrompt || null);
  const [installed, setInstalled] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [help, setHelp] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    const checkMobile = () => {
      const mobileUa = /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(window.navigator.userAgent);
      const coarseAndNarrow = Boolean(window.matchMedia?.('(pointer: coarse)').matches && window.innerWidth <= 768);
      setIsMobile(mobileUa || coarseAndNarrow);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setInstalled(Boolean(isStandalone));
    const syncPrompt = () => setInstallPrompt(window.__sbInstallPrompt || null);
    const onBeforeInstall = (event) => {
      event.preventDefault();
      window.__sbInstallPrompt = event;
      setInstallPrompt(event);
    };
    const onInstalled = () => { window.__sbInstallPrompt = null; setInstalled(true); setInstallPrompt(null); setHelp(''); };
    syncPrompt();
    window.addEventListener('sb-install-ready', syncPrompt);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('sb-install-ready', syncPrompt);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showQr || qrUrl) return;
    QRCode.toDataURL(window.location.origin, { width: 220, margin: 2, color: { dark: '#18332f', light: '#ffffff' } })
      .then(setQrUrl)
      .catch(() => {});
  }, [showQr, qrUrl]);

  // On desktop/laptop: show QR code button for logged-in customers and professionals
  if (!isMobile) {
    if (!user || (user.role !== 'customer' && user.role !== 'professional')) return null;
    return (
      <>
        <button type="button" className="btn ghost install-app-btn" onClick={() => setShowQr(true)}>
          {t('phoneQr')}
        </button>
        {showQr && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Open ServiceBridge on your phone"
            onClick={() => setShowQr(false)}
            style={{
              position: 'fixed', inset: 0, zIndex: 100,
              background: 'rgba(16, 42, 35, 0.45)',
              display: 'grid', placeItems: 'center', padding: 16,
            }}
          >
            <div
              className="card"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: 320, width: '100%', textAlign: 'center', padding: 24 }}
            >
              <h3 style={{ marginTop: 0 }}>{t('openOnPhone')}</h3>
              <p style={{ margin: '6px 0 14px', color: 'var(--mut)', fontSize: 14 }}>
                {t('scanQrDesc')}
              </p>
              {qrUrl ? (
                <img src={qrUrl} alt="QR code to open ServiceBridge on phone" style={{ width: 220, height: 220, borderRadius: 12, border: '1px solid var(--bd)' }} />
              ) : (
                <p>{t('generatingQr')}</p>
              )}
              <p style={{ margin: '10px 0 14px', fontSize: 12, color: 'var(--mut)', wordBreak: 'break-all' }}>
                {window.location.origin}
              </p>
              <button type="button" className="btn" style={{ width: '100%' }} onClick={() => setShowQr(false)}>
                {t('close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (installed) return null;

  const install = async () => {
    setHelp('');
    if (!installPrompt) {
      const isAppleMobile = /iPhone|iPad|iPod/i.test(window.navigator.userAgent);
      setHelp(isAppleMobile
        ? 'In Safari, tap Share, then choose “Add to Home Screen”. Open that icon to enable phone alerts.'
        : 'Open your browser menu (⋮ or Share) and choose “Install app” or “Add to Home screen”.');
      return;
    }
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result?.outcome === 'accepted') setInstalled(true);
    window.__sbInstallPrompt = null;
    setInstallPrompt(null);
  };

  return (
    <span className="install-app-wrap">
      <button type="button" className="btn ghost install-app-btn" onClick={install}>{t('installApp')}</button>
      {help && <span className="install-app-help" role="status">{help}</span>}
    </span>
  );
}
