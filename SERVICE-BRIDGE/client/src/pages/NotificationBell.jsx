import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { socket } from '../socket.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { playSosAlertSound, stopSosAlertSound, initSosAudioUnlock } from '../utils/sosSound.js';

export default function NotificationBell() {
  const { user } = useAuth();
  const { t } = useLang();
  const [n, setN] = useState(0);
  const [toast, setToast] = useState(null);
  const [askPush, setAskPush] = useState(false);
  const roleRef = useRef(user?.role);

  useEffect(() => {
    roleRef.current = user?.role;
  }, [user?.role]);

  useEffect(() => {
    initSosAudioUnlock();
    api.get('/notifications').then((r) => setN(r.data.data.unreadCount)).catch(() => {});
    if (!socket.connected) socket.connect();

    let timer;
    const onNotif = (payload = {}) => {
      const isSos = String(payload.title || '').toUpperCase().includes('SOS');
      if (isSos && (roleRef.current === 'admin' || roleRef.current === 'district_manager')) {
        playSosAlertSound();
      }
      setN((x) => x + 1);
      setToast({
        title: payload.title || 'New notification',
        body: payload.body || 'Tap to view details.',
        link: payload.link || '/notifications',
        isSos,
      });
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), isSos ? 15000 : 6500);

      // Show native mobile/browser popup when permission is granted
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const title = payload.title || 'ServiceBridge';
        const opts = {
          body: payload.body || 'You have a new update.',
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          data: { url: payload.link || '/notifications' },
        };
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(title, opts))
            .catch(() => { try { new Notification(title, opts); } catch {} });
        } else {
          try { new Notification(title, opts); } catch {}
        }
      }
    };

    const clear = () => setN(0);
    socket.on('notification', onNotif);
    window.addEventListener('notif-read', clear);
    return () => {
      clearTimeout(timer);
      socket.off('notification', onNotif);
      window.removeEventListener('notif-read', clear);
    };
  }, []);

  // Prompt mobile users (customer, professional, admin) once if browser notification permission hasn't been decided,
  // and auto-sync push subscription if permission was already granted.
  useEffect(() => {
    if (!user || !['customer', 'professional', 'admin', 'district_manager'].includes(user.role)) return;
    const isMobileUa = /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const isNarrowTouch = Boolean(window.matchMedia?.('(pointer: coarse)').matches && window.innerWidth <= 820);
    const isMobile = isMobileUa || isNarrowTouch;
    const dismissed = sessionStorage.getItem('sb_push_prompt_dismissed') === '1';
    if (isMobile && !dismissed && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      setAskPush(true);
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && 'serviceWorker' in navigator && 'PushManager' in window) {
      (async () => {
        try {
          const cfg = (await api.get('/notifications/push/config')).data.data;
          if (!cfg.configured || !cfg.publicKey) return;
          const reg = await navigator.serviceWorker.ready;
          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            const pad = '='.repeat((4 - (cfg.publicKey.length % 4)) % 4);
            const raw = atob((cfg.publicKey + pad).replace(/-/g, '+').replace(/_/g, '/'));
            const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
            sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
          }
          await api.post('/notifications/push/subscription', sub.toJSON());
        } catch {}
      })();
    }
  }, [user]);

  const enableMobilePopup = async () => {
    setAskPush(false);
    sessionStorage.setItem('sb_push_prompt_dismissed', '1');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted' || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
      const cfg = (await api.get('/notifications/push/config')).data.data;
      if (!cfg.configured || !cfg.publicKey) return;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const pad = '='.repeat((4 - (cfg.publicKey.length % 4)) % 4);
        const raw = atob((cfg.publicKey + pad).replace(/-/g, '+').replace(/_/g, '/'));
        const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      await api.post('/notifications/push/subscription', sub.toJSON());
    } catch {
      // In-app toast popups still work even if push registration fails
    }
  };

  return (
    <>
      <Link
        to="/notifications"
        className="btn ghost"
        aria-label={`Notifications${n > 0 ? ` (${n} unread)` : ''}`}
        title="Notifications"
        style={{ position: 'relative', width: 44, height: 44, minWidth: 44, padding: 0, justifyContent: 'center' }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {n > 0 && (
          <span
            style={{
              position: 'absolute', top: 2, right: 2, minWidth: 17, height: 17, padding: '0 4px',
              borderRadius: 999, background: '#dc2626', color: '#fff',
              fontSize: 10, fontWeight: 700, lineHeight: '17px', textAlign: 'center',
            }}
          >
            {n > 99 ? '99+' : n}
          </span>
        )}
      </Link>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="card"
          style={{
            position: 'fixed', bottom: 16, right: 16, left: 16, maxWidth: 380, marginLeft: 'auto',
            zIndex: 120, padding: 14, borderLeft: `4px solid ${toast.isSos ? '#b42318' : 'var(--g)'}`,
            background: toast.isSos ? '#fef2f2' : undefined,
            boxShadow: '0 14px 36px rgba(16, 42, 35, 0.2)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10,
          }}
        >
          <div>
            <strong style={{ display: 'block', fontSize: 14 }}>{toast.title}</strong>
            {toast.body && <small style={{ display: 'block', color: 'var(--mut)', marginTop: 2 }}>{toast.body}</small>}
            <div className="row" style={{ gap: 10, marginTop: 6 }}>
              <Link to={toast.link} onClick={() => { stopSosAlertSound(); setToast(null); }} style={{ fontSize: 13, fontWeight: 700, color: toast.isSos ? '#b42318' : undefined }}>
                {t('viewArrow')}
              </Link>
              {toast.isSos && (
                <button type="button" className="btn ghost" onClick={() => { stopSosAlertSound(); setToast(null); }} style={{ minHeight: 28, padding: '2px 8px', fontSize: 12, color: '#b42318', borderColor: '#f5c2c0' }}>
                  {t('silenceAlert')}
                </button>
              )}
            </div>
          </div>
          <button type="button" className="btn ghost" onClick={() => { stopSosAlertSound(); setToast(null); }} aria-label="Dismiss notification" style={{ padding: '4px 8px' }}>
            ✕
          </button>
        </div>
      )}

      {askPush && !toast && (
        <div
          role="dialog"
          aria-label="Enable mobile notifications"
          className="card"
          style={{
            position: 'fixed', bottom: 16, left: 16, right: 16, maxWidth: 380, marginLeft: 'auto',
            zIndex: 115, padding: 14, boxShadow: '0 14px 36px rgba(16, 42, 35, 0.2)',
          }}
        >
          <strong style={{ display: 'block', fontSize: 14 }}>{t('enableMobileNotifQ')}</strong>
          <small style={{ display: 'block', color: 'var(--mut)', margin: '4px 0 10px' }}>
            {t('enableMobileNotifDesc')}
          </small>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={enableMobilePopup}>{t('allow')}</button>
            <button type="button" className="btn ghost" onClick={() => { sessionStorage.setItem('sb_push_prompt_dismissed', '1'); setAskPush(false); }}>
              {t('notNow')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
