import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { api } from '../api.js';
import { getBrowserDistrict } from '../utils/districtLocation.js';

const services = [
  { key: 'plumbing', slug: 'plumbing', icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z' },
  { key: 'electrical', slug: 'electrical', icon: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z' },
  { key: 'carpentry', slug: 'carpentry', icon: 'M15 12l-8.5 8.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L12 9' },
  { key: 'painting', slug: 'painting', icon: 'M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z' },
  { key: 'acRepair', slug: 'ac-repair', icon: 'M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07 19.07 4.93' },
  { key: 'homeCleaning', slug: 'home-cleaning', icon: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14' },
  { key: 'applianceRepair', slug: 'appliance-repair', icon: 'M4 4h16v16H4zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  { key: 'moreServices', slug: 'all', icon: 'M4 6h16M4 12h16M4 18h16' },
];

export default function Landing() {
  const { user } = useAuth();
  const { t } = useLang();
  const [proStats, setProStats] = useState(null);
  const [liveDistrict, setLiveDistrict] = useState('');

  useEffect(() => {
    if (!user) {
      setLiveDistrict('');
      return;
    }
    let active = true;
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' })
        .then((p) => {
          if (p.state === 'granted' || p.state === 'prompt') {
            getBrowserDistrict().then((d) => {
              if (active && d) setLiveDistrict(d);
            });
          }
        })
        .catch(() => {});
    } else {
      getBrowserDistrict().then((d) => {
        if (active && d) setLiveDistrict(d);
      });
    }
    return () => { active = false; };
  }, [user]);

  const customerSteps = [
    [t('cStep1T'), t('cStep1D')],
    [t('cStep2T'), t('cStep2D')],
    [t('cStep3T'), t('cStep3D')],
    [t('cStep4T'), t('cStep4D')],
  ];
  const proSteps = [
    [t('pStep1T'), t('pStep1D')],
    [t('pStep2T'), t('pStep2D')],
    [t('pStep3T'), t('pStep3D')],
    [t('pStep4T'), t('pStep4D')],
  ];

  useEffect(() => {
    if (user?.role !== 'professional') {
      setProStats(null);
      return;
    }
    Promise.all([api.get('/payouts/mine'), api.get('/bookings/mine')])
      .then(([payRes, bookRes]) => {
        const summary = payRes.data.data.summary || {};
        const bookings = bookRes.data.data.items || [];
        const completed = bookings.filter((b) => b.status === 'COMPLETED');
        const lastJob = completed[0] || bookings[0] || null;
        setProStats({
          netPaise: summary.netPaise || 0,
          pendingPaise: summary.pendingPaise || 0,
          paidPaise: summary.paidPaise || 0,
          completedCount: completed.length,
          lastJob,
        });
      })
      .catch(() => setProStats(null));
  }, [user]);

  const inr = (paise = 0) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const activeSteps = user?.role === 'professional' ? proSteps : customerSteps;

  const isAdmin = user?.role === 'admin';
  const isDistrictManager = user?.role === 'district_manager';
  const isOps = isAdmin || isDistrictManager;
  const heroTitle = isDistrictManager
    ? t('districtManagerConsole')
    : isAdmin
      ? t('adminConsole')
      : user?.role === 'professional'
        ? t('heroTitlePro')
        : t('heroTitleCustomer');
  const heroSub = isDistrictManager
    ? t('districtManagerSub')
    : isAdmin
      ? t('adminConsoleSub')
      : user?.role === 'professional'
        ? t('heroSubPro')
        : t('heroSubCustomer');
  const opsLinks = isAdmin
    ? [
        ['/admin', t('proManagement')],
        ['/admin/categories', t('serviceCategories')],
        ['/admin/video', t('interviewTitle')],
        ['/admin/payments', t('paymentsPayouts')],
        ['/admin/analytics', t('analytics')],
        ['/messages', 'Communication Box'],
      ]
    : [
        ['/manager', t('proManagement')],
        ['/admin/map', 'District Service Map'],
        ['/messages', 'Communication Box'],
        ['/admin/video', t('interviewTitle')],
        ['/admin/complaints', t('complaints')],
      ];

  const hour = new Date().getHours();
  const greetingKey = hour >= 1 && hour < 12 ? 'goodMorning' : hour >= 12 && hour < 17 ? 'goodAfternoon' : 'goodEvening';

  return (
    <main>
      <section className="hero wrap">
        <div className="hero-grid">
          <div>
            {user?.name && (
              <p style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700, color: 'var(--g)' }}>
                {t(greetingKey)}, {user.name}
              </p>
            )}
            <span className="pill">{user ? (isDistrictManager ? (user.managedDistrict || liveDistrict || user.city || t('cities')) : (liveDistrict || user.city || t('cities'))) : t('cities')}</span>
            <h1>{heroTitle}</h1>
            <p>{heroSub}</p>
            {user ? (
              <div className="row">
                <Link to="/dashboard" className="btn">{t('goToDashboard')}</Link>
                {user.role === 'customer' && (
                  <Link to="/customer/requests/new" className="btn ghost">{t('createServiceRequest')}</Link>
                )}
                {user.role === 'professional' && (
                  <Link to="/professional/requests" className="btn ghost">{t('browseRequests')}</Link>
                )}
              </div>
            ) : (
              <div className="row">
                <Link to="/register" className="btn">{t('getStarted')}</Link>
                <Link to="/login" className="btn ghost">{t('login')}</Link>
              </div>
            )}
            <div className="hero-trust">
              <span>✓ {t('verified')}</span>
              <span>✓ 15 km</span>
              <span>✓ English · ಕನ್ನಡ · हिन्दी</span>
            </div>
          </div>

          <aside className="hero-panel" aria-label={isDistrictManager ? t('districtManagerConsole') : isAdmin ? t('adminConsole') : t('howItWorks')}>
            {isOps ? (
              <>
                <h3>{isDistrictManager ? t('districtManagerConsole') : t('adminConsole')}</h3>
                {opsLinks.map(([to, label], idx) => (
                  <Link
                    key={to}
                    to={to}
                    className="hero-panel-item"
                    style={{ textDecoration: 'none', justifyContent: 'space-between' }}
                  >
                    <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                      <span className="hero-panel-dot">{idx + 1}</span>
                      <span>{label}</span>
                    </span>
                    <span>→</span>
                  </Link>
                ))}
              </>
            ) : (
              <>
                <h3>{user?.role === 'professional' ? t('yourWorkflow') : t('howItWorks')}</h3>
                {activeSteps.map(([title], idx) => (
                  <div className="hero-panel-item" key={idx}>
                    <span className="hero-panel-dot">{idx + 1}</span>
                    <span>{title}</span>
                  </div>
                ))}
              </>
            )}
          </aside>
        </div>
      </section>

      {user?.role === 'professional' ? (
        <section className="wrap">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>{t('yourWorkEarnings')}</h2>
            <Link to="/professional/earnings">{t('viewFullEarnings')}</Link>
          </div>
          {!proStats ? (
            <p><small>Loading…</small></p>
          ) : (
            <div className="grid">
              <div className="card">
                <small>{t('totalEarnedNet')}</small>
                <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{inr(proStats.netPaise)}</strong>
                <small>{t('paid')}: {inr(proStats.paidPaise)} · {t('pending')}: {inr(proStats.pendingPaise)}</small>
              </div>
              <div className="card">
                <small>{t('completedJobs')}</small>
                <strong style={{ fontSize: 24, display: 'block', marginTop: 4 }}>{proStats.completedCount}</strong>
                <small><Link to="/bookings">{t('viewBookings')}</Link></small>
              </div>
              <div className="card">
                <small>{t('lastWorked')}</small>
                {proStats.lastJob ? (
                  <>
                    <strong style={{ display: 'block', marginTop: 4 }}>
                      {proStats.lastJob.requestId?.category || 'Service job'} ({proStats.lastJob.status.replace('_', ' ')})
                    </strong>
                    <small style={{ display: 'block', marginTop: 4 }}>
                      {proStats.lastJob.requestId?.address || '-'}
                    </small>
                    <small>
                      {proStats.lastJob.requestId?.preferredDate} · {inr(proStats.lastJob.amountPaise)}
                    </small>
                  </>
                ) : (
                  <p style={{ margin: '6px 0 0' }}><small>{t('noJobsYet')} <Link to="/professional/requests">{t('browseRequests')}</Link></small></p>
                )}
              </div>
            </div>
          )}
        </section>
      ) : !isOps ? (
        <section className="wrap" id="services">
          <h2>{t('servicesHeading')}</h2>
          <div className="grid">
            {services.map((s) => (
              <Link className="card service-card" key={s.slug} to={user ? `/services/${s.slug}` : '/login'}>
                <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
                  <span className="service-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d={s.icon} />
                    </svg>
                  </span>
                  <strong>{t(s.key)}</strong>
                </div>
                <span aria-hidden="true" style={{ color: 'var(--g)', fontWeight: 800 }}>→</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {!isOps && (
        <section className="band" id="how-it-works">
          <div className="wrap">
            <h2>{user?.role === 'professional' ? t('yourWorkflow') : t('howItWorks')}</h2>
            <div className="grid">
              {activeSteps.map(([title, desc], i) => (
                <div className="card" key={i}><span className="num">{i + 1}</span><h3>{title}</h3><p>{desc}</p></div>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer
        className="foot"
        style={{ padding: '14px 16px', fontSize: '12.5px', lineHeight: 1.4 }}
      >
        {t('footerCollege')}
        <br />
        <p style={{ margin: '2px 0' }}>{t('contactLabel')}: servicebridge57@gmail.com</p>
        © {new Date().getFullYear()} ServiceBridge. {t('allRightsReserved')}
      </footer>
    </main>
  );
}
