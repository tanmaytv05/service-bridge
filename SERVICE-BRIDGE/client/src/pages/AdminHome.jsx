import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import '../phase2.css';

const STATUSES = ['under_review', 'pending', 'approved', 'rejected', 'suspended', 'removed'];
const ACTIVE_BOOKINGS_NOTE = 'Removal is blocked while the professional has active bookings.';

export default function AdminHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLang();
  const isSuperAdmin = user?.role === 'admin';
  const [status, setStatus] = useState('under_review');
  const [items, setItems] = useState([]);
  const [sel, setSel] = useState(null);
  const [reason, setReason] = useState('');
  const [aadhaarNote, setAadhaarNote] = useState('');
  const [docNote, setDocNote] = useState('');
  const [recType, setRecType] = useState('approve');
  const [recNote, setRecNote] = useState('');
  const [removeReason, setRemoveReason] = useState('');
  const [msg, setMsg] = useState('');

  const loadList = () => api.get('/admin/professionals', { params: { status } }).then((r) => setItems(r.data.data.items)).catch((e) => setMsg(errorText(e)));
  useEffect(() => { setSel(null); loadList(); }, [status]);

  const open = async (id) => {
    try { setSel((await api.get(`/admin/professionals/${id}`)).data.data); setReason(''); setAadhaarNote(''); setDocNote(''); setRecType('approve'); setRecNote(''); setRemoveReason(''); setMsg(''); }
    catch (e) { setMsg(errorText(e)); }
  };
  async function decide(decision) {
    setMsg('');
    try { await api.patch(`/admin/professionals/${sel.profile._id}/decision`, { decision, reason }); await open(sel.profile._id); await loadList(); setMsg(`Done: ${decision}`); }
    catch (e) { setMsg(errorText(e)); }
  }
  async function reviewAadhaar(decision) {
    setMsg('');
    try { await api.patch(`/admin/professionals/${sel.profile._id}/aadhaar`, { decision, note: aadhaarNote }); await open(sel.profile._id); await loadList(); setMsg(`Aadhaar check ${decision === 'approve' ? 'approved' : 'rejected'}.`); }
    catch (e) { setMsg(errorText(e)); }
  }
  async function reqDocChange() {
    setMsg('');
    try { await api.patch(`/admin/professionals/${sel.profile._id}/request-document-change`, { note: docNote }); await open(sel.profile._id); setMsg('Document change requested.'); }
    catch (e) { setMsg(errorText(e)); }
  }
  async function sendRecommendation() {
    setMsg('');
    try { await api.patch(`/admin/professionals/${sel.profile._id}/recommend`, { recommendation: recType, note: recNote }); await open(sel.profile._id); setMsg('Recommendation sent to Super Admin.'); }
    catch (e) { setMsg(errorText(e)); }
  }
  async function remove() {
    if (!sel || !window.confirm(`Remove ${sel.profile.userId?.name || 'this professional'} from ServiceBridge?`)) return;
    setMsg('');
    try { const r = await api.delete(`/admin/professionals/${sel.profile._id}`, { data: { reason: removeReason } }); await open(sel.profile._id); await loadList(); setMsg(`Professional removed. ${r.data.data.rejectedQuotationCount} open quotation(s) rejected.`); }
    catch (e) { setMsg(errorText(e)); }
  }
  async function permanentDelete() {
    if (!sel || sel.profile.status !== 'removed') return;
    if (!window.confirm(`Permanently delete ${sel.profile.userId?.name || 'this removed account'}? This cannot be undone.`)) return;
    setMsg('');
    try {
      await api.delete(`/admin/professionals/${sel.profile._id}/permanent`);
      setSel(null);
      await loadList();
      setMsg('Removed account permanently deleted.');
    } catch (e) { setMsg(errorText(e)); }
  }

  const ADMIN_SECTIONS = isSuperAdmin
    ? [
        { to: '/admin/categories', title: t('serviceCategories'), desc: t('serviceCategoriesDesc') },
        { to: '/admin/payments', title: t('paymentsPayouts'), desc: t('paymentsPayoutsDesc') },
        { to: '/admin/video', title: t('interviewTitle'), desc: t('videoVerificationDesc') },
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

      {msg && <p className={msg.startsWith('Done') || msg.startsWith('Aadhaar check') || msg.startsWith('Professional removed') ? 'ok' : 'error'} role="alert">{msg}</p>}
      <div className="split" style={{ marginTop: 12 }}>
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          {items.length === 0 && (
            <div className="card">
              <p style={{ margin: 0, color: 'var(--mut)' }}>{t('noProsWithStatus')}</p>
            </div>
          )}
          {items.map((i) => <button key={i._id} type="button" className="item" onClick={() => navigate(`/admin/professionals/${i._id}`)}><strong>{i.userId?.name || 'Unnamed account'}</strong>{i.addedByAdmin && <small> · Added by admin</small>}<br /><small>{i.categories.join(', ')} · {i.city}</small></button>)}
        </div>
        <div className="card">
          {!sel ? (
            <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--mut)' }}>
              <strong style={{ display: 'block', color: 'var(--ink)', marginBottom: 4 }}>Select a professional to review</strong>
              <small>Choose any applicant from the list on the left to inspect their profile, Aadhaar check, live photo, and verification status.</small>
            </div>
          ) : (
            <>
              <h2 style={{ margin: 0 }}>{sel.profile.userId?.name || 'Unnamed account'} <span className={`badge ${sel.profile.status}`}>{sel.profile.status.replace('_', ' ')}</span></h2>
              {sel.profile.addedByAdmin && <p><strong>Added by admin</strong></p>}
              <p>{sel.profile.userId?.email} · {sel.profile.userId?.phone}</p>
              <p><strong>Categories:</strong> {sel.profile.categories.join(', ')}<br /><strong>Skills:</strong> {sel.profile.skills.join(', ') || '-'}<br /><strong>Experience:</strong> {sel.profile.experienceYears} years<br /><strong>Areas:</strong> {sel.profile.serviceAreas.join(', ') || '-'}<br /><strong>About:</strong> {sel.profile.bio || '-'}</p>
              <section className="card" style={{ margin: '12px 0' }}>
                <strong>Aadhaar verification</strong>
                <p>Status: {sel.profile.aadhaarStatus || 'not submitted'} · Last four digits: {sel.profile.aadhaarLast4 ? `•••• ${sel.profile.aadhaarLast4}` : 'not provided'}</p>
                {sel.profile.aadhaarReviewNote && <p>Previous admin note: {sel.profile.aadhaarReviewNote}</p>}
                {sel.profile.aadhaarStatus === 'pending' && <>
                  <label>Review note (required)<input value={aadhaarNote} onChange={(e) => setAadhaarNote(e.target.value)} minLength={3} maxLength={300} /></label>
                  <div className="row"><button className="btn" disabled={aadhaarNote.trim().length < 3} onClick={() => reviewAadhaar('approve')}>Approve Aadhaar</button><button className="btn ghost" disabled={aadhaarNote.trim().length < 3} onClick={() => reviewAadhaar('reject')}>Reject Aadhaar</button></div>
                </>}
              </section>
              <p><strong>Live photo:</strong></p>
              {sel.profile.livePhotoData ? <img src={sel.profile.livePhotoData} alt={`Live photo of ${sel.profile.userId?.name}`} style={{ width: 220, maxWidth: '100%', borderRadius: 10 }} /> : <p>No live photo captured.</p>}
              <p><strong>Other documents:</strong></p>
              <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
                {sel.documents.map((d) => (
                  <div key={d._id} style={{ padding: 8, borderRadius: 8, background: 'var(--sf)' }}>
                    <div><strong>{d.docType.replace('_', ' ')}</strong>{d.documentRef ? `: ${d.documentRef}` : ''}</div>
                    {d.photoData && <img src={d.photoData} alt={d.documentRef || d.docType} style={{ width: 220, maxWidth: '100%', borderRadius: 8, marginTop: 6 }} />}
                  </div>
                ))}
              </div>
              {sel.profile.status !== 'removed' && (
                <section className="card" style={{ margin: '10px 0' }}>
                  <strong>{t('requestDocChange')}</strong>
                  <label>{t('docChangeNoteLabel')}<input value={docNote} onChange={(e) => setDocNote(e.target.value)} minLength={3} maxLength={300} placeholder="e.g. Please re-upload clear Driving License copy" /></label>
                  <button type="button" className="btn ghost" disabled={docNote.trim().length < 3} onClick={reqDocChange}>{t('requestDocChange')}</button>
                </section>
              )}

              {sel.profile.managerRecommendation?.recommendation && (
                <section className="card" style={{ margin: '10px 0', borderLeft: '4px solid var(--g)' }}>
                  <strong>District Manager Recommendation: {sel.profile.managerRecommendation.recommendation.toUpperCase()}</strong>
                  <p style={{ margin: '4px 0 0' }}>{sel.profile.managerRecommendation.note}</p>
                  {sel.profile.managerRecommendation.by?.name && (
                    <small>Sent by {sel.profile.managerRecommendation.by.name}</small>
                  )}
                </section>
              )}

              {!isSuperAdmin && sel.profile.status !== 'removed' && (
                <section className="card" style={{ margin: '10px 0' }}>
                  <strong>Approach / Recommend to Super Admin</strong>
                  <small style={{ display: 'block', margin: '4px 0 8px', color: 'var(--mut)' }}>
                    Only Super Admin can make final Approve, Reject, or Suspend decisions. Send your verification findings to Super Admin.
                  </small>
                  <label>
                    Recommendation
                    <select value={recType} onChange={(e) => setRecType(e.target.value)}>
                      <option value="approve">Recommend Approval</option>
                      <option value="reject">Recommend Rejection</option>
                      <option value="escalate">Escalate / Flag for Admin</option>
                    </select>
                  </label>
                  <label>
                    Note to Super Admin (required)
                    <input value={recNote} onChange={(e) => setRecNote(e.target.value)} minLength={3} maxLength={300} placeholder="e.g. Aadhaar, documents and interview verified" />
                  </label>
                  <button type="button" className="btn" disabled={recNote.trim().length < 3} onClick={sendRecommendation}>
                    Send to Super Admin
                  </button>
                </section>
              )}

              {isSuperAdmin && (sel.profile.status === 'under_review' || sel.profile.status === 'suspended') && <>
                <label>Reason (required for reject or suspend)<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></label>
                <div className="row">
                  <button className="btn" onClick={() => decide('approve')}>Approve application</button>
                  {sel.profile.status === 'under_review' && <button className="btn ghost" disabled={reason.trim().length < 3} onClick={() => decide('reject')}>Reject application</button>}
                  {sel.profile.status === 'under_review' && <button className="btn ghost" disabled={reason.trim().length < 3} onClick={() => decide('suspend')}>Suspend</button>}
                </div>
                <small>Application approval also requires an approved Aadhaar check, a saved photo, and a passed Phase 7 video check. Review the video check on the Video verification page.</small>
              </>}

              {isSuperAdmin && sel.profile.status !== 'removed' && <section className="card" style={{ marginTop: 16 }}>
                <strong>Remove professional</strong>
                <p>{ACTIVE_BOOKINGS_NOTE} The account and payment history will remain available for audit.</p>
                <label>Removal reason<input value={removeReason} onChange={(e) => setRemoveReason(e.target.value)} minLength={3} maxLength={300} /></label>
                <button className="btn ghost" disabled={removeReason.trim().length < 3} onClick={remove}>Remove professional</button>
              </section>}
              {sel.profile.removalReason && <p><strong>Removal reason:</strong> {sel.profile.removalReason}</p>}
              {isSuperAdmin && sel.profile.status === 'removed' && (
                <section className="card" style={{ marginTop: 12, borderLeft: '4px solid #dc2626' }}>
                  <strong>{t('permanentDeleteTitle')}</strong>
                  <small style={{ display: 'block', margin: '4px 0 10px' }}>{t('permanentDeleteDesc')}</small>
                  <button type="button" className="btn ghost" style={{ color: '#b42318', borderColor: '#f5c2c0' }} onClick={permanentDelete}>
                    {t('permanentDeleteBtn')}
                  </button>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
