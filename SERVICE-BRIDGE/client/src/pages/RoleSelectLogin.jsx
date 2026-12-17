import { Link } from 'react-router-dom';
import Brand from '../Brand.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';

export default function RoleSelectLogin() {
  const { t } = useLang();

  const PUBLIC_ROLES = [
    {
      key: 'customer',
      title: t('customer'),
      tag: t('customerRoleTag'),
      desc: t('customerRoleDesc'),
      features: [
        t('custFeat1'),
        t('custFeat2'),
        t('custFeat3'),
        t('custFeat4'),
      ],
      loginTo: '/login/customer',
      loginLabel: t('customerLoginBtn'),
      signupTo: '/register?role=customer',
      signupLabel: t('customerSignupBtn'),
      accent: '#165B43',
      soft: '#E6F4EE',
      icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    },
    {
      key: 'professional',
      title: t('professional'),
      tag: t('proRoleTag'),
      desc: t('proRoleDesc'),
      features: [
        t('proFeat1'),
        t('proFeat2'),
        t('proFeat3'),
        t('proFeat4'),
      ],
      loginTo: '/login/professional',
      loginLabel: t('proLoginBtn'),
      signupTo: '/register?role=professional',
      signupLabel: t('proSignupBtn'),
      accent: '#0f766e',
      soft: '#e6f6f4',
      icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
    },
  ];

  return (
    <main className="role-select-shell">
      <div className="role-select-head">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
          <Brand />
        </div>
        <span className="pill">{t('welcomeTitle')}</span>
        <h1>{t('chooseSignIn')}</h1>
        <p>{t('selectAccountType')}</p>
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
                <h2 style={{ textTransform: 'capitalize' }}>{r.title}</h2>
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
              <Link to={r.signupTo} className="btn secondary" style={{ width: '100%' }}>
                {r.signupLabel}
              </Link>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
