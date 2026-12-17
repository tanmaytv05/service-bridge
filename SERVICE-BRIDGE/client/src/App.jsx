import { Component, lazy, Suspense, useState, useEffect } from 'react';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { useLang } from './i18n/LanguageContext.jsx';
import Brand from './Brand.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import Landing from './pages/Landing.jsx';
import NotificationBell from './pages/NotificationBell.jsx';
import InstallAppButton from './components/InstallAppButton.jsx';

const ServiceDetail = lazy(() => import('./pages/ServiceDetail.jsx'));
const LoginCustomer = lazy(() => import('./pages/LoginCustomer.jsx'));
const LoginProfessional = lazy(() => import('./pages/LoginProfessional.jsx'));
const LoginAdmin = lazy(() => import('./pages/LoginAdmin.jsx'));
const LoginManager = lazy(() => import('./pages/LoginManager.jsx'));
const RoleSelectLogin = lazy(() => import('./pages/RoleSelectLogin.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const ProfessionalHome = lazy(() => import('./pages/ProfessionalHome.jsx'));
const AdminHome = lazy(() => import('./pages/AdminHome.jsx'));
const CustomerHome = lazy(() => import('./pages/CustomerHome.jsx'));
const AdminCategories = lazy(() => import('./pages/AdminCategories.jsx'));
const AdminAddProfessional = lazy(() => import('./pages/AdminAddProfessional.jsx'));
const NewRequest = lazy(() => import('./pages/NewRequest.jsx'));
const MyRequests = lazy(() => import('./pages/MyRequests.jsx'));
const RequestDetail = lazy(() => import('./pages/RequestDetail.jsx'));
const ProfessionalRequests = lazy(() => import('./pages/ProfessionalRequests.jsx'));
const Bookings = lazy(() => import('./pages/Bookings.jsx'));
const Earnings = lazy(() => import('./pages/Earnings.jsx'));
const AdminPayments = lazy(() => import('./pages/AdminPayments.jsx'));
const AdminVideo = lazy(() => import('./pages/AdminVideo.jsx'));
const ProfessionalReviews = lazy(() => import('./pages/ProfessionalReviews.jsx'));
const AdminComplaints = lazy(() => import('./pages/AdminComplaints.jsx'));
const AdminAnalytics = lazy(() => import('./pages/AdminAnalytics.jsx'));
const AdminAnalyticsDetail = lazy(() => import('./pages/AdminAnalyticsDetail.jsx'));
const AdminDistrictManagers = lazy(() => import('./pages/AdminDistrictManagers.jsx'));
const AdminMap = lazy(() => import('./pages/AdminMap.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const Referrals = lazy(() => import('./pages/Referrals.jsx'));
const Terms = lazy(() => import('./pages/Terms.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Support = lazy(() => import('./pages/Support.jsx'));
const AdminProfessionalDetail = lazy(() => import('./pages/AdminProfessionalDetail.jsx'));
const AdminSos = lazy(() => import('./pages/AdminSos.jsx'));
const Messages = lazy(() => import('./pages/Messages.jsx'));

function OtpToast() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    let timer;
    const onOtp = (e) => {
      setToast(e.detail || null);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 15000);
    };
    window.addEventListener('sb-otp-toast', onOtp);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('sb-otp-toast', onOtp);
    };
  }, []);
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="card"
      style={{
        position: 'fixed',
        top: 14,
        left: 14,
        right: 14,
        maxWidth: 380,
        margin: '0 auto',
        zIndex: 200,
        padding: '12px 14px',
        borderLeft: `4px solid ${toast.isError ? '#f97066' : 'var(--g)'}`,
        background: toast.isError ? '#912018' : '#165B43',
        color: '#fff',
        boxShadow: '0 14px 36px rgba(16, 42, 35, 0.28)',
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <div>
        <small style={{ color: toast.isError ? '#fecaca' : '#f7c86b', fontWeight: 700, display: 'block' }}>{toast.title}</small>
        <strong style={{ fontSize: 16, letterSpacing: 0.4, color: '#fff' }}>{toast.body}</strong>
      </div>
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label="Close OTP notification"
        style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 0, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontWeight: 700 }}
      >
        ✕
      </button>
    </div>
  );
}

function Nav() {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useLang();
  const { pathname, hash } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }, [pathname, hash]);

  const close = () => setOpen(false);
  const linkStyle = (active) => ({
    display: 'block',
    padding: '10px 14px',
    borderRadius: 10,
    fontWeight: 600,
    color: active ? 'var(--g-dark)' : 'var(--ink)',
    background: active ? 'var(--gl)' : 'transparent',
    textDecoration: 'none',
  });

  return (
    <>
      <header className="nav">
        <div className="row" style={{ gap: 10 }}>
          <button
            type="button"
            className="btn ghost nav-menu-btn"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            style={{ width: 44, height: 44, minWidth: 44, padding: 0, justifyContent: 'center' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <Brand />
        </div>
        <div className="row" style={{ gap: 8, alignItems: 'center', marginLeft: 'auto', flexShrink: 0, flexWrap: 'nowrap' }}>
          {!user && (
            <nav className="row nav-public-links" aria-label="Public navigation">
              <Link to="/">{t('home')}</Link>
              <Link to="/#services">{t('servicesHeading')}</Link>
              <Link to="/#how-it-works">{t('howItWorks')}</Link>
            </nav>
          )}
          <select
            className="nav-lang-select"
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            style={{
              width: 'auto',
              maxWidth: 108,
              height: 44,
              minHeight: 44,
              padding: '0 8px',
              borderRadius: 12,
              border: '1px solid var(--bd)',
              background: '#fff',
              color: 'var(--ink)',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <option value="en">English</option>
            <option value="kn">ಕನ್ನಡ</option>
            <option value="hi">हिन्दी</option>
          </select>
          {user ? (
            <NotificationBell />
          ) : (
            <>
              <Link to="/login">{t('login')}</Link>
              <Link to="/register" className="btn secondary">{t('signup')}</Link>
            </>
          )}
        </div>
      </header>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation sidebar"
          onClick={close}
          style={{
            position: 'fixed', inset: 0, zIndex: 90,
            background: 'rgba(16, 42, 35, 0.42)',
            display: 'flex',
          }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 280, maxWidth: '85vw', height: '100%',
              background: '#ffffff', padding: 20,
              boxShadow: '12px 0 40px rgba(16, 42, 35, 0.16)',
              display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto',
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Brand compact />
              <button type="button" className="btn ghost" onClick={close} aria-label="Close menu" style={{ padding: '6px 10px' }}>✕</button>
            </div>

            <Link to="/" style={linkStyle(pathname === '/')} onClick={close}>{t('home')}</Link>
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  style={linkStyle(
                    pathname === '/dashboard'
                    || (user.role === 'district_manager' && pathname.startsWith('/manager'))
                    || pathname.startsWith(`/${user.role}`)
                  )}
                  onClick={close}
                >
                  {t('dashboard')}
                </Link>
                {user.role === 'customer' && <Link to="/customer/requests" style={linkStyle(pathname.startsWith('/customer/requests'))} onClick={close}>{t('myRequests')}</Link>}
                {user.role === 'customer' && <Link to="/customer/referrals" style={linkStyle(pathname === '/customer/referrals')} onClick={close}>{t('referFriend')}</Link>}
                {user.role === 'professional' && <Link to="/professional/requests" style={linkStyle(pathname === '/professional/requests')} onClick={close}>{t('requests')}</Link>}
                {user.role === 'professional' && <Link to="/professional/earnings" style={linkStyle(pathname === '/professional/earnings')} onClick={close}>{t('earnings')}</Link>}
                {user.role === 'professional' && <Link to="/professional/reviews" style={linkStyle(pathname === '/professional/reviews')} onClick={close}>{t('reviews')}</Link>}
                {(user.role === 'customer' || user.role === 'professional') && <Link to="/bookings" style={linkStyle(pathname === '/bookings')} onClick={close}>{t('bookings')}</Link>}
                {(user.role === 'customer' || user.role === 'professional') && <Link to="/support" style={linkStyle(pathname === '/support')} onClick={close}>{t('customerCare')}</Link>}
                {(user.role === 'admin' || user.role === 'district_manager' || user.role === 'professional') && <Link to="/messages" style={linkStyle(pathname === '/messages')} onClick={close}>{t('commBox')}</Link>}
                <Link to="/notifications" style={linkStyle(pathname === '/notifications')} onClick={close}>{t('notifications')}</Link>
                <Link to="/profile" style={linkStyle(pathname === '/profile')} onClick={close}>{t('profile')}</Link>
                <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--bd)', display: 'grid', gap: 8 }}>
                  <InstallAppButton />
                  <button type="button" className="btn ghost" style={{ justifyContent: 'center' }} onClick={() => { close(); logout(); }}>{t('logout')}</button>
                </div>
              </>
            ) : (
              <>
                <Link to="/#services" style={linkStyle(hash === '#services')} onClick={close}>{t('servicesHeading')}</Link>
                <Link to="/#how-it-works" style={linkStyle(hash === '#how-it-works')} onClick={close}>{t('howItWorks')}</Link>
                <Link to="/login" style={linkStyle(pathname.startsWith('/login'))} onClick={close}>{t('login')}</Link>
                <Link to="/register" style={linkStyle(pathname === '/register')} onClick={close}>{t('signup')}</Link>
                <Link to="/terms" style={linkStyle(pathname === '/terms')} onClick={close}>{t('terms')}</Link>
                <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--bd)' }}>
                  <InstallAppButton />
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

function LoadingFallback() {
  const { t } = useLang();
  return <p className="center">{t('loading')}</p>;
}

function DashboardRedirect() {
  const { user, loading } = useAuth();
  const { t } = useLang();
  if (loading) return <p className="center">{t('loading')}</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'district_manager' ? '/manager/dashboard' : `/${user.role}/dashboard`} replace />;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  const { t } = useLang();
  if (loading) return <p className="center">{t('loading')}</p>;
  if (user) return <Navigate to={user.role === 'district_manager' ? '/manager/dashboard' : `/${user.role}/dashboard`} replace />;
  return children;
}

function ErrorFallback() {
  const { t } = useLang();
  return (
    <main className="wrap narrow">
      <div className="card">
        <h2>{t('somethingWentWrong')}</h2>
        <p className="muted">{t('pageLoadError')}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>{t('refreshPage')}</button>
      </div>
    </main>
  );
}

function NotFoundPage() {
  const { t } = useLang();
  return (
    <main className="wrap narrow">
      <div className="card">
        <h2>{t('pageNotFound')}</h2>
        <p className="muted">{t('pageNotFoundDesc')}</p>
        <Link to="/" className="btn">{t('goHome')}</Link>
      </div>
    </main>
  );
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return <ErrorFallback />;
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <>
      <OtpToast />
      <Nav />
      <RouteErrorBoundary>
      <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/services/:slug" element={<ProtectedRoute><ServiceDetail /></ProtectedRoute>} />
        <Route path="/login" element={<GuestOnly><RoleSelectLogin /></GuestOnly>} />
        <Route path="/login/customer" element={<GuestOnly><LoginCustomer /></GuestOnly>} />
        <Route path="/login/professional" element={<GuestOnly><LoginProfessional /></GuestOnly>} />
        <Route path="/internal/admin/login" element={<GuestOnly><LoginAdmin /></GuestOnly>} />
        <Route path="/internal/manager/login" element={<GuestOnly><LoginManager /></GuestOnly>} />
        <Route path="/register" element={<Register />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/customer/dashboard" element={<ProtectedRoute roles={['customer']}><CustomerHome /></ProtectedRoute>} />
        <Route path="/customer" element={<ProtectedRoute roles={['customer']}><CustomerHome /></ProtectedRoute>} />
        <Route path="/customer/referrals" element={<ProtectedRoute roles={['customer']}><Referrals /></ProtectedRoute>} />
        <Route path="/professional/dashboard" element={<ProtectedRoute roles={['professional']}><ProfessionalHome /></ProtectedRoute>} />
        <Route path="/professional" element={<ProtectedRoute roles={['professional']}><ProfessionalHome /></ProtectedRoute>} />
        <Route path="/admin/categories" element={<ProtectedRoute roles={['admin']}><AdminCategories /></ProtectedRoute>} />
        <Route path="/admin/professionals/new" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminAddProfessional /></ProtectedRoute>} />
        <Route path="/admin/professionals/:id" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminProfessionalDetail /></ProtectedRoute>} />
        <Route path="/admin/district-managers" element={<ProtectedRoute roles={['admin']}><AdminDistrictManagers /></ProtectedRoute>} />
        <Route path="/admin/dashboard" element={<ProtectedRoute roles={['admin']}><AdminHome /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminHome /></ProtectedRoute>} />
        <Route path="/manager/dashboard" element={<ProtectedRoute roles={['district_manager']}><AdminHome /></ProtectedRoute>} />
        <Route path="/manager" element={<ProtectedRoute roles={['district_manager']}><AdminHome /></ProtectedRoute>} />
        <Route path="/district_manager" element={<Navigate to="/manager/dashboard" replace />} />
        <Route path="/customer/requests/new" element={<ProtectedRoute roles={['customer']}><NewRequest /></ProtectedRoute>} />
        <Route path="/customer/requests/:id" element={<ProtectedRoute roles={['customer']}><RequestDetail /></ProtectedRoute>} />
        <Route path="/customer/requests" element={<ProtectedRoute roles={['customer']}><MyRequests /></ProtectedRoute>} />
        <Route path="/professional/requests" element={<ProtectedRoute roles={['professional']}><ProfessionalRequests /></ProtectedRoute>} />
        <Route path="/professional/earnings" element={<ProtectedRoute roles={['professional']}><Earnings /></ProtectedRoute>} />
        <Route path="/admin/payments" element={<ProtectedRoute roles={['admin']}><AdminPayments /></ProtectedRoute>} />
        <Route path="/admin/video" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminVideo /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/professional/reviews" element={<ProtectedRoute roles={['professional']}><ProfessionalReviews /></ProtectedRoute>} />
        <Route path="/admin/complaints" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminComplaints /></ProtectedRoute>} />
        <Route path="/admin/sos" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminSos /></ProtectedRoute>} />
        <Route path="/admin/analytics" element={<ProtectedRoute roles={['admin']}><AdminAnalytics /></ProtectedRoute>} />
        <Route path="/admin/analytics/:metric" element={<ProtectedRoute roles={['admin']}><AdminAnalyticsDetail /></ProtectedRoute>} />
        <Route path="/admin/map" element={<ProtectedRoute roles={['admin', 'district_manager']}><AdminMap /></ProtectedRoute>} />
        <Route path="/bookings" element={<ProtectedRoute roles={['customer', 'professional']}><Bookings /></ProtectedRoute>} />
        <Route path="/support" element={<ProtectedRoute roles={['customer', 'professional']}><Support /></ProtectedRoute>} />
        <Route path="/messages" element={<ProtectedRoute roles={['admin', 'district_manager', 'professional']}><Messages /></ProtectedRoute>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
      </RouteErrorBoundary>
    </>
  );
}
