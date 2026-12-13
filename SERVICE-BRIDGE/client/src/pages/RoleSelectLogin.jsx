import { Link } from 'react-router-dom';
import Brand from '../Brand.jsx';

const ROLES = [
  {
    key: 'customer',
    title: 'Customer',
    tag: 'Homeowners & Residents',
    desc: 'Request trusted local services, compare quotations, verify visits with OTP, and pay securely.',
    to: '/login/customer',
    cta: 'Customer Login',
    accent: '#16745b',
    soft: '#e8f4ee',
    icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  },
  {
    key: 'professional',
    title: 'Professional',
    tag: 'Verified Technicians',
    desc: 'Browse nearby service requests, send competitive quotes, manage bookings, and track payouts.',
    to: '/login/professional',
    cta: 'Professional Login',
    accent: '#0f766e',
    soft: '#e6f6f4',
    icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  },
  {
    key: 'manager',
    title: 'Manager',
    tag: 'District Operations',
    desc: 'Verify professionals in your assigned city, run video interviews, view the service map, and handle SOS.',
    to: '/login/manager',
    cta: 'Manager Login',
    accent: '#155e75',
    soft: '#e6f3f8',
    icon: 'M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10zm0-7a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  },
  {
    key: 'admin',
    title: 'Admin',
    tag: 'Super Admin Console',
    desc: 'Manage platform categories, commissions, payouts, analytics, and appoint District Managers.',
    to: '/login/admin',
    cta: 'Admin Login',
    accent: '#1e3a4c',
    soft: '#eaf0f4',
    icon: 'M12 2 4 5v6c0 5.25 3.4 10.15 8 11.4 4.6-1.25 8-6.15 8-11.4V5l-8-3z',
  },
];

export default function RoleSelectLogin() {
  return (
    <main className="role-select-shell">
      <div className="role-select-head">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
          <Brand />
        </div>
        <span className="pill">Choose your portal</span>
        <h1>Sign in to ServiceBridge</h1>
        <p>Select your account role to continue to your dedicated login portal.</p>
      </div>

      <section className="role-grid" aria-label="Role login options">
        {ROLES.map((r) => (
          <article
            key={r.key}
            className="role-card"
            style={{ '--role-accent': r.accent, '--role-soft': r.soft }}
          >
            <div>
              <div className="role-card-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={r.icon} />
                </svg>
              </div>
              <div style={{ marginTop: 14 }}>
                <span className="role-card-tag">{r.tag}</span>
                <h2>{r.title}</h2>
                <p>{r.desc}</p>
              </div>
            </div>
            <Link to={r.to} className="btn">
              {r.cta} →
            </Link>
          </article>
        ))}
      </section>

      <p className="auth-switch" style={{ marginTop: 26 }}>
        New to ServiceBridge? <Link to="/register">Create a Customer or Professional account</Link>
      </p>
    </main>
  );
}
