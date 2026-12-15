import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const STATUSES = ['under_review', 'pending', 'approved', 'rejected', 'suspended', 'removed'];

export default function AdminHome() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { t } = useLang();
  const isSuperAdmin = user?.role === 'admin';
  const initTab = searchParams.get('tab') === 'customers' ? 'customers' : 'professionals';
  const initStatus = STATUSES.includes(searchParams.get('status')) ? searchParams.get('status') : 'under_review';
  const [viewTab, setViewTab] = useState(initTab);
  const [status, setStatus] = useState(initStatus);
  const [items, setItems] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const nextTab = searchParams.get('tab');
    const nextStatus = searchParams.get('status');
    if (nextTab === 'customers' || nextTab === 'professionals') setViewTab(nextTab);
    if (STATUSES.includes(nextStatus)) setStatus(nextStatus);
  }, [searchParams]);

  const loadList = () => api.get('/admin/professionals', { params: { status } }).then((r) => setItems(r.data.data.items)).catch((e) => setMsg(errorText(e)));
  const loadCustomers = () => api.get('/admin/customers').then((r) => setCustomers(r.data.data.items || [])).catch((e) => setMsg(errorText(e)));
  useEffect(() => { loadList(); }, [status]);
  useEffect(() => { loadCustomers(); }, []);

  const ADMIN_SECTIONS = isSuperAdmin
    ? [
        { to: '/admin/categories', title: t('serviceCategories'), desc: t('serviceCategoriesDesc') },
        { to: '/admin/payments', title: t('paymentsPayouts'), desc: t('paymentsPayoutsDesc') },
        { to: '/admin/video', title: t('interviewTitle'), desc: t('videoVerificationDesc') },
        { to: '/admin/sos', title: 'SOS Emergency Alerts', desc: 'View customer phone, exact GPS & assigned technician' },
        { to: '/admin/complaints', title: t('complaints'), desc: t('complaintsDesc') },
        { to: '/admin/analytics', title: t('analytics'), desc: t('analyticsDesc') },
        { to: '/admin/district-managers', title: t('districtManagersTitle'), desc: t('districtManagersCardDesc') },
        { to: '/admin/map', title: 'District Service Map', desc: 'View professionals plotted on the city map' },
        { to: '/messages', title: 'Communication Box', desc: 'Message District Managers' },
      ]
    : [
        { to: '/admin/map', title: 'District Service Map', desc: 'View professionals in your assigned city on the map' },
        { to: '/messages', title: 'Communication Box', desc: 'Message professionals in your city or Super Admin' },
        { to: '/admin/video', title: t('interviewTitle'), desc: t('videoVerificationDesc') },
        { to: '/admin/sos', title: 'SOS Emergency Alerts', desc: 'View customer phone, exact GPS & assigned technician' },
        { to: '/admin/complaints', title: t('complaints'), desc: t('complaintsDesc') },
      ];

  return (
    <main className="wrap">
      <section className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20, background: 'linear-gradient(135deg, #ffffff 0%, #eff8f3 100%)' }}>
        <div>
          <span className="eyebrow">{isSuperAdmin ? t('adminConsole') : `${t('districtManagerConsole')} · ${user?.managedDistrict || ''}`}</span>
          <h1 style={{ margin: '4px 0 6px' }}>{t('proManagement')}</h1>
          <p style={{ margin: 0, color: 'var(--mut)' }}>{isSuperAdmin ? t('adminConsoleSub') : t('districtManagerSub')}</p>
        </div>
        <Link to="/admin/professionals/new" className="btn">{t('addProfessional')}</Link>
      </section>

      <div className="grid" style={{ marginBottom: 24 }}>
        {ADMIN_SECTIONS.map((s) => (
          <Link key={s.to} to={s.to} className="card" style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}>
            <strong style={{ display: 'block', fontSize: 16, color: 'var(--g-dark)' }}>{s.title}</strong>
            <small style={{ color: 'var(--mut)' }}>{s.desc}</small>
          </Link>
        ))}
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          className={viewTab === 'professionals' ? 'btn' : 'btn ghost'}
          onClick={() => setViewTab('professionals')}
        >
          Professionals
        </button>
        <button
          type="button"
          className={viewTab === 'customers' ? 'btn' : 'btn ghost'}
          onClick={() => setViewTab('customers')}
        >
          Customers ({customers.length})
        </button>
      </div>

      {viewTab === 'professionals' ? (
        <>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>{t('appsDirectory')}</h2>
            <span className="pill">{items.length} {status.replace('_', ' ')}</span>
          </div>
          <div className="row" style={{ gap: 8, marginBottom: 16 }}>
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                className={status === s ? 'btn' : 'btn ghost'}
                onClick={() => setStatus(s)}
                style={{ textTransform: 'capitalize' }}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>

          {msg && <p className="error" role="alert">{msg}</p>}
          <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            {items.length === 0 && (
              <div className="card">
                <p style={{ margin: 0, color: 'var(--mut)' }}>{t('noProsWithStatus')}</p>
              </div>
            )}
            {items.map((i) => (
              <button
                key={i._id}
                type="button"
                className="item"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', textAlign: 'left' }}
                onClick={() => navigate(`/admin/professionals/${i._id}`)}
              >
                <span>
                  <strong>{i.userId?.name || 'Unnamed account'}</strong>
                  {i.addedByAdmin && <small> · Added by admin</small>}
                  <br />
                  <small>{i.categories.join(', ')} · {i.city}</small>
                </span>
                <span style={{ color: 'var(--g)', fontWeight: 700 }}>Verify →</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>
              {isSuperAdmin ? 'Customers Directory' : `Customers in ${user?.managedDistrict || 'Your City'}`}
            </h2>
            <span className="pill">{customers.length} customers</span>
          </div>
          {msg && <p className="error" role="alert">{msg}</p>}
          <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            {customers.length === 0 && (
              <div className="card">
                <p style={{ margin: 0, color: 'var(--mut)' }}>No customers found in this area yet.</p>
              </div>
            )}
            {customers.map((c) => (
              <div
                key={c._id}
                className="item"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
              >
                <div>
                  <strong>{c.name || 'Unnamed customer'}</strong>
                  <small style={{ display: 'block', color: 'var(--mut)' }}>
                    {c.city || '—'} · {c.phone || '—'} · {c.email || '—'}
                  </small>
                </div>
                <span className="pill">{c.status || 'active'}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
