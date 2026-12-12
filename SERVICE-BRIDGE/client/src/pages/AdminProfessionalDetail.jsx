import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { showAlertPopup } from '../utils/otpPopup.js';
import '../phase2.css';

const ACTIVE_BOOKINGS_NOTE = 'Removal is blocked while the professional has active bookings.';

export default function AdminProfessionalDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLang();
  const isSuperAdmin = user?.role === 'admin';

  const [sel, setSel] = useState(null);
  const [reason, setReason] = useState('');
  const [aadhaarNote, setAadhaarNote] = useState('');
  const [docNote, setDocNote] = useState('');
  const [recType, setRecType] = useState('approve');
  const [recNote, setRecNote] = useState('');
  const [removeReason, setRemoveReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await api.get(`/admin/professionals/${id}`);
      setSel(r.data.data);
    } catch (e) {
      setMsg(errorText(e));
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  async function decide(decision) {
    setBusy(true);
    setMsg('');
    try {
      await api.patch(`/admin/professionals/${id}/decision`, { decision, reason });
      await load();
      const label = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'suspended';
      const text = `Application ${label}!`;
      setMsg(text);
      showAlertPopup(text, 'Verification Updated', false);
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Action Failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function reviewAadhaar(decision) {
    setBusy(true);
    setMsg('');
    try {
      await api.patch(`/admin/professionals/${id}/aadhaar`, { decision, note: aadhaarNote });
      await load();
      const text = `Aadhaar check ${decision === 'approve' ? 'approved' : 'rejected'}.`;
      setMsg(text);
      showAlertPopup(text, 'Aadhaar Review', false);
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Aadhaar Review Failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function reqDocChange() {
    setBusy(true);
    setMsg('');
    try {
      await api.patch(`/admin/professionals/${id}/request-document-change`, { note: docNote });
      await load();
      setDocNote('');
      setMsg('Document change requested.');
      showAlertPopup('Document update request sent to the professional.', 'Document Request', false);
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Request Failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function sendRecommendation() {
    setBusy(true);
    setMsg('');
    try {
      await api.patch(`/admin/professionals/${id}/recommend`, { recommendation: recType, note: recNote });
      await load();
      setMsg('Note sent to Super Admin.');
      showAlertPopup('Your note has been sent to Super Admin.', 'Sent to Admin', false);
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!sel || !window.confirm(`Remove ${sel.profile.userId?.name || 'this professional'} from ServiceBridge?`)) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await api.delete(`/admin/professionals/${id}`, { data: { reason: removeReason } });
      await load();
      const text = `Professional removed. ${r.data.data.rejectedQuotationCount} open quotation(s) rejected.`;
      setMsg(text);
      showAlertPopup(text, 'Professional Removed', false);
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Remove Failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function permanentDelete() {
    if (!sel || sel.profile.status !== 'removed') return;
    if (!window.confirm(`Permanently delete ${sel.profile.userId?.name || 'this removed account'}? This cannot be undone.`)) return;
    setBusy(true);
    setMsg('');
    try {
      await api.delete(`/admin/professionals/${id}/permanent`);
      showAlertPopup('Removed account permanently deleted.', 'Deleted', false);
      navigate('/admin');
    } catch (e) {
      const err = errorText(e);
      setMsg(err);
      showAlertPopup(err, 'Delete Failed', true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap">
      <Link to="/admin">{t('backToVerification')}</Link>
      {msg && <p className={msg.toLowerCase().includes('fail') || msg.toLowerCase().includes('error') || msg.toLowerCase().includes('required') || msg.toLowerCase().includes('must') ? 'error' : 'success'} role="alert" style={{ marginTop: 12 }}>{msg}</p>}

      {!sel ? (
        <div className="card" style={{ marginTop: 16 }}>
          <p style={{ margin: 0, color: 'var(--mut)' }}>Loading applicant details…</p>
        </div>
      ) : (
        <div className="card" style={{ marginTop: 16 }}>
          <h1 style={{ margin: '0 0 6px' }}>
            {sel.profile.userId?.name || 'Unnamed account'}{' '}
            <span className={`badge ${sel.profile.status}`}>{sel.profile.status.replace('_', ' ')}</span>
          </h1>
          {sel.profile.addedByAdmin && <p><strong>Added by admin</strong></p>}
          <p>{sel.profile.userId?.email} · {sel.profile.userId?.phone} · <strong>{sel.profile.city}</strong></p>
          <p>
            <strong>Categories:</strong> {sel.profile.categories.join(', ')}<br />
            <strong>Skills:</strong> {sel.profile.skills.join(', ') || '-'}<br />
            <strong>Experience:</strong> {sel.profile.experienceYears} years<br />
            <strong>Areas:</strong> {sel.profile.serviceAreas.join(', ') || '-'}<br />
            <strong>About:</strong> {sel.profile.bio || '-'}
          </p>

          <section className="card" style={{ margin: '12px 0' }}>
            <strong>Aadhaar verification</strong>
            <p>
              Status: {sel.profile.aadhaarStatus || 'not submitted'} · Last four digits:{' '}
              {sel.profile.aadhaarLast4 ? `•••• ${sel.profile.aadhaarLast4}` : 'not provided'}
            </p>
            {sel.profile.aadhaarReviewNote && <p>Previous admin note: {sel.profile.aadhaarReviewNote}</p>}
            {sel.profile.aadhaarStatus === 'pending' && (
              <>
                <label>Review note (required)<input value={aadhaarNote} onChange={(e) => setAadhaarNote(e.target.value)} minLength={3} maxLength={300} /></label>
                <div className="row">
                  <button type="button" className="btn" disabled={busy || aadhaarNote.trim().length < 3} onClick={() => reviewAadhaar('approve')}>Approve Aadhaar</button>
                  <button type="button" className="btn ghost" disabled={busy || aadhaarNote.trim().length < 3} onClick={() => reviewAadhaar('reject')}>Reject Aadhaar</button>
                </div>
              </>
            )}
          </section>

          <p><strong>Live photo:</strong></p>
          {sel.profile.livePhotoData
            ? <img src={sel.profile.livePhotoData} alt={`Live photo of ${sel.profile.userId?.name}`} style={{ width: 220, maxWidth: '100%', borderRadius: 10 }} />
            : <p>No live photo captured.</p>}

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
              <button type="button" className="btn ghost" disabled={busy || docNote.trim().length < 3} onClick={reqDocChange}>{t('requestDocChange')}</button>
            </section>
          )}

          {['under_review', 'pending', 'suspended'].includes(sel.profile.status) && (
            <section className="card" style={{ margin: '12px 0', borderLeft: '4px solid var(--g)' }}>
              <strong>Verification Decision</strong>
              <label style={{ marginTop: 8 }}>
                Reason (required for reject or suspend)
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
              </label>
              <div className="row">
                <button type="button" className="btn" disabled={busy} onClick={() => decide('approve')}>Approve application</button>
                {sel.profile.status !== 'suspended' && (
                  <button type="button" className="btn ghost" disabled={busy || reason.trim().length < 3} onClick={() => decide('reject')}>Reject application</button>
                )}
                {sel.profile.status !== 'suspended' && (
                  <button type="button" className="btn ghost" disabled={busy || reason.trim().length < 3} onClick={() => decide('suspend')}>Suspend</button>
                )}
              </div>
              <small>Application approval requires an approved Aadhaar check, a saved photo, and a passed video interview check.</small>
            </section>
          )}

          {sel.profile.managerRecommendation?.recommendation && (
            <section className="card" style={{ margin: '10px 0', borderLeft: '4px solid #0284c7' }}>
              <strong>District Manager Note: {sel.profile.managerRecommendation.recommendation.toUpperCase()}</strong>
              <p style={{ margin: '4px 0 0' }}>{sel.profile.managerRecommendation.note}</p>
              {sel.profile.managerRecommendation.by?.name && <small>Sent by {sel.profile.managerRecommendation.by.name}</small>}
            </section>
          )}

          {!isSuperAdmin && sel.profile.status !== 'removed' && (
            <section className="card" style={{ margin: '10px 0' }}>
              <strong>Approach / Escalate to Super Admin</strong>
              <label>
                Note type
                <select value={recType} onChange={(e) => setRecType(e.target.value)}>
                  <option value="approve">Recommend Approval</option>
                  <option value="reject">Recommend Rejection</option>
                  <option value="escalate">Escalate / Flag for Super Admin</option>
                </select>
              </label>
              <label>
                Note to Super Admin (required)
                <input value={recNote} onChange={(e) => setRecNote(e.target.value)} minLength={3} maxLength={300} placeholder="e.g. Verified in Shivamogga, ready for review" />
              </label>
              <button type="button" className="btn ghost" disabled={busy || recNote.trim().length < 3} onClick={sendRecommendation}>
                Send Note to Super Admin
              </button>
            </section>
          )}

          {isSuperAdmin && sel.profile.status !== 'removed' && (
            <section className="card" style={{ marginTop: 16 }}>
              <strong>Remove professional</strong>
              <p>{ACTIVE_BOOKINGS_NOTE} The account and payment history will remain available for audit.</p>
              <label>Removal reason<input value={removeReason} onChange={(e) => setRemoveReason(e.target.value)} minLength={3} maxLength={300} /></label>
              <button type="button" className="btn ghost" disabled={busy || removeReason.trim().length < 3} onClick={remove}>Remove professional</button>
            </section>
          )}

          {sel.profile.removalReason && <p><strong>Removal reason:</strong> {sel.profile.removalReason}</p>}

          {isSuperAdmin && sel.profile.status === 'removed' && (
            <section className="card" style={{ marginTop: 12, borderLeft: '4px solid #dc2626' }}>
              <strong>{t('permanentDeleteTitle')}</strong>
              <small style={{ display: 'block', margin: '4px 0 10px' }}>{t('permanentDeleteDesc')}</small>
              <button type="button" className="btn ghost" disabled={busy} style={{ color: '#b42318', borderColor: '#f5c2c0' }} onClick={permanentDelete}>
                {t('permanentDeleteBtn')}
              </button>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
