import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import ProfessionalSetup from './ProfessionalSetup.jsx';

export default function Profile() {
  const { user } = useAuth();
  const { t } = useLang();
  if (!user) return null;

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <span className="eyebrow">{t('profile')}</span>
          <h1 style={{ margin: '4px 0 0' }}>{t('myProfile')}</h1>
        </div>
        <Link to="/dashboard" className="btn ghost">{t('backToDashboard')}</Link>
      </div>

      <section className="card" style={{ maxWidth: 560 }}>
        <div style={{ display: 'grid', gap: 14 }}>
          <div>
            <small>{t('fullName')}</small>
            <strong style={{ display: 'block', fontSize: 18, marginTop: 2 }}>{user.name}</strong>
          </div>
          <div>
            <small>{t('emailAddress')}</small>
            <strong style={{ display: 'block', fontSize: 16, marginTop: 2 }}>{user.email}</strong>
          </div>
          <div>
            <small>{t('mobileNumber')}</small>
            <strong style={{ display: 'block', fontSize: 16, marginTop: 2 }}>{user.phone}</strong>
          </div>
          <div className="row" style={{ gap: 24 }}>
            <div>
              <small>{t('role')}</small>
              <strong style={{ display: 'block', textTransform: 'capitalize', marginTop: 2 }}>{user.role === 'customer' ? t('roleCustomer') : user.role === 'professional' ? t('roleProfessional') : user.role === 'district_manager' ? t('districtManagerConsole') : t('roleAdmin')}</strong>
            </div>
            <div>
              <small>{t('city')}</small>
              <strong style={{ display: 'block', marginTop: 2 }}>{user.city}</strong>
            </div>
            <div>
              <small>{t('status')}</small>
              <span className="pill" style={{ display: 'inline-block', marginTop: 2 }}>{user.status === 'active' ? t('statusActive') : user.status}</span>
            </div>
          </div>
        </div>
      </section>
      {user.role === 'professional' && <ProfessionalSetup />}
    </main>
  );
}
