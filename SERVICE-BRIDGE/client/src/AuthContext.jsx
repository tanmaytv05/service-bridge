import { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken } from './api.js';
import { showAlertPopup } from './utils/otpPopup.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/auth/session')
      .then((r) => {
        const u = r.data?.data?.user || null;
        if (!u) setToken(null);
        setUser(u);
      })
      .catch(() => { setToken(null); setUser(null); })
      .finally(() => setLoading(false));
    const onExpired = (e) => {
      setToken(null);
      setUser(null);
      showAlertPopup(e.detail?.message || 'You were logged out because your account was signed in on another device.', 'Logged Out', true);
    };
    window.addEventListener('sb-session-expired', onExpired);
    return () => window.removeEventListener('sb-session-expired', onExpired);
  }, []);

  const login = async (body) => { const r = await api.post('/auth/login', body); return r.data.data; };
  const verifyEmailOtp = async (body) => { const r = await api.post('/auth/login/email-otp/verify', body); setToken(r.data.data.token); setUser(r.data.data.user); return r.data.data.user; };
  const requestLoginOtp = async (phone, portal) => { const r = await api.post('/auth/login/otp/request', { phone, ...(portal ? { portal } : {}) }); return r.data.data; };
  const verifyLoginOtp = async (body) => { const r = await api.post('/auth/login/otp/verify', body); setToken(r.data.data.token); setUser(r.data.data.user); return r.data.data.user; };
  const register = async (body) => { const r = await api.post('/auth/register', body); setToken(r.data.data.token); setUser(r.data.data.user); return r.data.data.user; };
  const logout = async () => {
    // Detach this device before another person signs in on the same phone/browser.
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/');
        const subscription = await registration?.pushManager?.getSubscription();
        if (subscription) {
          try { await api.delete('/notifications/push/subscription', { data: { endpoint: subscription.endpoint } }); }
          finally { await subscription.unsubscribe(); }
        }
      }
    } catch {
      // Logout must still work if push settings or connectivity are unavailable.
    }
    try { await api.post('/auth/logout'); } finally { setToken(null); setUser(null); }
  };

  return <AuthContext.Provider value={{ user, loading, login, verifyEmailOtp, requestLoginOtp, verifyLoginOtp, register, logout }}>{children}</AuthContext.Provider>;
}
