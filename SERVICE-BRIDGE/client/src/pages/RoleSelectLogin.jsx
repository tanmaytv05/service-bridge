import { Link } from 'react-router-dom';
import Brand from '../Brand.jsx';

const PUBLIC_ROLES = [
  {
    key: 'customer',
    title: 'Customer',
    tag: 'Homeowners & Residents',
    desc: 'Find trusted local professionals for home repairs and services.',
    features: [
      'Book local services',
      'Compare professional quotations',
      'Track bookings & verify visits with OTP',
      'Make payments, submit reviews & complaints',
    ],
    loginTo: '/login/customer',
    loginLabel: 'Customer Login',
    signupTo: '/register?role=customer',
    signupLabel: 'Customer Sign Up',
    accent: '#16745b',
    soft: '#e8f4ee',
    icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  },
  {
    key: 'professional',
    title: 'Professional',
    tag: 'Service Providers',
    desc: 'Grow your local service business with verified customer requests.',
    features: [
      'Register & complete verification',
      'Receive nearby service requests',
      'Send quotations & manage bookings',
      'Track earnings and payouts',
    ],
    loginTo: '/login/professional',
    loginLabel: 'Professional Login',
    signupTo: '/register?role=professional',
    signupLabel: 'Professional Sign Up',
    accent: '#0f766e',
    soft: '#e6f6f4',
    icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  },
];

export default function RoleSelectLogin() {
  return (
    <main className="role-select-shell">
      <div className="role-select-head">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
          <Brand />
        </div>
        <span className="pill">Welcome to ServiceBridge</span>
        <h1>Choose how you want to sign in</h1>
        <p>Select your account type to continue to your ServiceBridge portal.</p>
      </div>

      <section className="role-grid role-grid-two" aria-label="Public login options">
        {PUBLIC_ROLES.map((r) => (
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
              <ul className="role-card-list">
                {r.features.map((f) => <li key={f}>✓ {f}</li>)}
              </ul>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              <Link to={r.loginTo} className="btn">
                {r.loginLabel} →
              </Link>
              <Link to={r.signupTo} className="btn ghost" style={{ width: '100%', color: r.accent, borderColor: 'var(--bd)' }}>
                {r.signupLabel}
              </Link>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
