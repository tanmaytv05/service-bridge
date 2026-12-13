import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { compressImage } from '../utils/compressImage.js';
import { showAlertPopup } from '../utils/otpPopup.js';
import { CITIES } from '../cities.js';
import ProfessionalLocation from './ProfessionalLocation.jsx';
import VideoVerificationCard from './VideoVerificationCard.jsx';
import '../phase2.css';

const split = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const EDITABLE = ['pending', 'rejected'];

function CameraPhoto({ profile, canCapture, onSaved, setMessage }) {
  const { t } = useLang();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  }
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => setMessage({ type: 'error', text: 'Allow camera access, then try again.' }));
    }
  }, [cameraOn]);

  async function openCamera() {
    setMessage({ type: '', text: '' });
    if (!navigator.mediaDevices?.getUserMedia) return setMessage({ type: 'error', text: 'Camera access is unavailable. Open this site on localhost or HTTPS and allow camera access.' });
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      streamRef.current = stream;
      setPreview('');
      setCameraOn(true);
    } catch {
      setMessage({ type: 'error', text: 'Could not open the camera. Check browser camera permission and try again.' });
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) return setMessage({ type: 'error', text: 'Wait for the camera preview to appear, then capture again.' });
    const scale = Math.min(1, 480 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.62);
    if (data.length > 550000) return setMessage({ type: 'error', text: 'The captured photo is too large. Move closer to a plain background and retake it.' });
    setPreview(data);
    stopCamera();
    setMessage({ type: '', text: '' });
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      await api.put('/professionals/live-photo', { photoData: preview });
      setPreview('');
      await onSaved();
      setMessage({ type: 'ok', text: 'Camera photo saved.' });
    } catch (e) { setMessage({ type: 'error', text: errorText(e) }); }
    finally { setBusy(false); }
  }

  return (
    <section className="card" style={{ display: 'grid', gap: 12 }}>
      <p>{t('cameraPhotoDesc')}</p>
      {profile?.livePhotoData && <div><strong>{t('savedPhoto')}</strong><br /><img src={profile.livePhotoData} alt="Your saved profile photo" style={{ width: 180, maxWidth: '100%', borderRadius: 10, marginTop: 8 }} /></div>}
      {cameraOn && <video ref={videoRef} autoPlay playsInline muted style={{ width: 320, maxWidth: '100%', borderRadius: 10, background: '#111' }} />}
      {preview && <div><strong>{t('preview')}</strong><br /><img src={preview} alt="Camera photo preview" style={{ width: 240, maxWidth: '100%', borderRadius: 10, marginTop: 8 }} /></div>}
      {canCapture && <div className="row">
        {!cameraOn && <button type="button" className="btn ghost" onClick={openCamera}>{profile?.livePhotoData ? t('retakePhoto') : t('openCamera')}</button>}
        {cameraOn && <><button type="button" className="btn" onClick={capture}>{t('capturePhoto')}</button><button type="button" className="btn ghost" onClick={stopCamera}>{t('closeCamera')}</button></>}
        {preview && <><button type="button" className="btn" disabled={busy} onClick={save}>{busy ? t('saving') : t('savePhoto')}</button><button type="button" className="btn ghost" onClick={openCamera}>{t('retake')}</button></>}
      </div>}
      {!canCapture && !profile?.livePhotoData && <small>{t('photoCaptureNote')}</small>}
    </section>
  );
}

export default function ProfessionalSetup() {
  const { t, tCat } = useLang();
  const LABEL = { pending: t('statusPending'), under_review: t('statusUnderReview'), approved: t('statusApproved'), rejected: t('statusRejected'), suspended: t('statusSuspended'), removed: t('statusRemoved') };
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ bio: '', categories: [], skills: '', experienceYears: 0, serviceAreas: '', city: 'Shivamogga' });
  const [doc, setDoc] = useState({ docType: 'govt_id', documentRef: '', photoData: '', consent: false });
  const [editingDocId, setEditingDocId] = useState(null);
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [cats, setCats] = useState([]);
  const [docCameraOn, setDocCameraOn] = useState(false);
  const docVideoRef = useRef(null);
  const docStreamRef = useRef(null);
  const docGalleryRef = useRef(null);

  function stopDocCamera() {
    docStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    docStreamRef.current = null;
    setDocCameraOn(false);
  }
  useEffect(() => () => docStreamRef.current?.getTracks().forEach((tr) => tr.stop()), []);
  useEffect(() => {
    if (docCameraOn && docVideoRef.current && docStreamRef.current) {
      docVideoRef.current.srcObject = docStreamRef.current;
      docVideoRef.current.play().catch(() => setMsg({ type: 'error', text: 'Allow camera access, then try again.' }));
    }
  }, [docCameraOn]);

  async function openDocCamera() {
    setMsg({ type: '', text: '' });
    if (!navigator.mediaDevices?.getUserMedia) {
      return setMsg({ type: 'error', text: 'Camera is unavailable here. Use Choose from Gallery instead.' });
    }
    try {
      stopDocCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      docStreamRef.current = stream;
      setDocCameraOn(true);
    } catch {
      setMsg({ type: 'error', text: 'Could not open camera. Check permission or choose from gallery.' });
    }
  }

  function captureDocPhoto() {
    const video = docVideoRef.current;
    if (!video?.videoWidth) return setMsg({ type: 'error', text: 'Wait for camera preview, then capture.' });
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    let q = 0.88;
    let out = canvas.toDataURL('image/webp', q);
    while (out.length > 380000 && q > 0.5) {
      q -= 0.1;
      out = canvas.toDataURL('image/webp', q);
    }
    setDoc((prev) => ({ ...prev, photoData: out }));
    stopDocCamera();
  }

  async function load() {
    const d = (await api.get('/professionals/me')).data.data;
    setData(d);
    if (d.profile) {
      const p = d.profile;
      setForm({ bio: p.bio || '', categories: p.categories, skills: p.skills.join(', '), experienceYears: p.experienceYears, serviceAreas: p.serviceAreas.join(', '), city: p.city || 'Shivamogga' });
    }
  }
  useEffect(() => { api.get('/categories').then((r) => setCats(r.data.data.items)); }, []);
  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: errorText(e) })); }, []);

  async function run(fn, okText) {
    setMsg({ type: '', text: '' });
    try { await fn(); await load(); setMsg({ type: 'ok', text: okText }); }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }); }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggle = (c) => setForm({ ...form, categories: form.categories.includes(c) ? form.categories.filter((x) => x !== c) : [...form.categories, c] });

  async function submitAadhaar(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      await api.put('/professionals/aadhaar', { aadhaarNumber, consent: aadhaarConsent });
      setAadhaarNumber('');
      setAadhaarConsent(false);
      await load();
      setMsg({ type: 'ok', text: 'Aadhaar details verified and sent for admin review. The full number was not saved.' });
    } catch (e) {
      const text = errorText(e);
      setMsg({ type: 'error', text });
      showAlertPopup(text, 'Aadhaar Verification');
    }
  }

  if (!data) return <p className="center">Loading…</p>;
  const p = data.profile;
  const editable = !p || EDITABLE.includes(p.status);
  const aadhaarEditable = !!p && (editable || p.aadhaarStatus === 'rejected' || Boolean(p.docChangeRequested)) && (p.aadhaarStatus !== 'approved' || Boolean(p.docChangeRequested));
  const photoEditable = !!p && (editable || (p.addedByAdmin && p.status === 'approved' && !p.livePhotoCapturedAt));
  const docsEditable = !!p && (!['approved', 'suspended', 'removed'].includes(p.status) || Boolean(p.docChangeRequested));

  return (
    <div style={{ marginTop: 24 }}>
      <div className="card">
        <p>{t('applicationStatus')}: <span className={`badge ${p?.status || 'pending'}`}>{p ? LABEL[p.status] || p.status : t('profileNotCreated')}</span></p>
        {p?.addedByAdmin && <p><strong>{t('addedByAdmin')}</strong></p>}
        {p?.status === 'rejected' && <p className="error">{t('reasonLabel')}: {p.rejectionReason}</p>}
        {p?.status === 'under_review' && <p>{t('underReviewNote')}</p>}
        {p?.status === 'approved' && <p>{t('approvedNote')}</p>}
        {p?.status === 'suspended' && <p className="error">{t('suspendedNote')} {t('reasonLabel')}: {p.rejectionReason}</p>}
        {p?.status === 'removed' && <p className="error">{t('removedNote')} {t('reasonLabel')}: {p.removalReason}</p>}
        {p?.docChangeRequested && (
          <p className="error" role="alert" style={{ marginTop: 8 }}>
            <strong>{t('docChangeRequestedBanner')}:</strong> {p.docChangeNote}
          </p>
        )}
      </div>
      {msg.text && <p className={msg.type === 'error' ? 'error' : 'ok'} role="alert">{msg.text}</p>}

      <h2>{t('stepYourProfile')}</h2>
      <form className="card" onSubmit={(e) => { e.preventDefault(); run(() => api.put('/professionals/profile', { ...form, skills: split(form.skills), serviceAreas: split(form.serviceAreas), experienceYears: Number(form.experienceYears) }), t('profileSaved')); }}>
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
          <div className="checks">{cats.map((c) => <label key={c.slug}><input type="checkbox" checked={form.categories.includes(c.slug)} onChange={() => toggle(c.slug)} />{tCat(c.slug, c.name)}</label>)}</div>
          <label>{t('aboutYou')}<input value={form.bio} onChange={set('bio')} maxLength={500} /></label>
          <label>{t('skillsComma')}<input value={form.skills} onChange={set('skills')} /></label>
          <label>{t('yearsOfExp')}<input type="number" min="0" max="60" value={form.experienceYears} onChange={set('experienceYears')} /></label>
          <label>{t('serviceAreasComma')}<input value={form.serviceAreas} onChange={set('serviceAreas')} /></label>
          <label>{t('city')}<select value={form.city} onChange={set('city')}>{Object.keys(CITIES).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <button className="btn">{t('saveProfile')}</button>
        </fieldset>
      </form>

      {p && <>
        <h2>{t('stepAadhaarCheck')}</h2>
        <div className="card">
          <p>{t('aadhaarDemoNote')}</p>
          <p>{t('status')}: <span className={`badge ${p.aadhaarStatus === 'approved' ? '' : p.aadhaarStatus === 'rejected' ? 'rejected' : 'pending'}`}>{(p.aadhaarStatus || 'not_submitted').replace('_', ' ')}</span>{p.aadhaarLast4 && <> · {t('lastFourDigits')}: <strong>•••• {p.aadhaarLast4}</strong></>}</p>
          {p.aadhaarReviewNote && <p>{t('adminNote')}: {p.aadhaarReviewNote}</p>}
          {aadhaarEditable && <form onSubmit={submitAadhaar} style={{ display: 'grid', gap: 10 }}>
            <label>{t('demoAadhaarLabel')}<input type="password" inputMode="numeric" autoComplete="off" maxLength={12} pattern="[0-9]{12}" value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))} required /></label>
            <label className="checks"><input type="checkbox" checked={aadhaarConsent} onChange={(e) => setAadhaarConsent(e.target.checked)} required />{t('aadhaarConsentText')}</label>
            <button className="btn ghost" disabled={aadhaarNumber.length !== 12 || !aadhaarConsent}>{t('sendAadhaarReview')}</button>
          </form>}
        </div>

        <h2>{t('stepLivePhoto')}</h2>
        <CameraPhoto profile={p} canCapture={photoEditable} onSaved={load} setMessage={setMsg} />

        <h2>{t('stepOtherDocs')}</h2>
        <div className="card">
          <p>{t('otherDocsNote')}</p>
          {data.documents.length > 0 && (
            <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
              {data.documents.map((d) => (
                <div key={d._id} style={{ padding: 10, borderRadius: 10, background: 'var(--sf)', display: 'grid', gap: 6 }}>
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>
                      {d.docType === 'govt_id' ? t('govtIdDoc') : d.docType === 'pcc' ? t('pccDoc') : d.docType === 'identity' ? t('identityDoc') : d.docType === 'address' ? t('addressDoc') : t('skillCertificate')}
                      {d.documentRef ? `: ${d.documentRef}` : ''}
                    </strong>
                    {docsEditable && (
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn ghost"
                          style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                          onClick={() => {
                            setEditingDocId(d._id);
                            setDoc({ docType: d.docType, documentRef: d.documentRef || '', photoData: d.photoData || '', consent: true });
                          }}
                        >
                          {t('editDoc')}
                        </button>
                        <button
                          type="button"
                          className="btn ghost"
                          style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                          onClick={() => run(() => api.delete(`/professionals/documents/${d._id}`), t('docDeleted'))}
                        >
                          {t('deleteDoc')}
                        </button>
                      </div>
                    )}
                  </div>
                  {d.photoData && <img src={d.photoData} alt={d.documentRef || d.docType} style={{ width: 220, maxWidth: '100%', borderRadius: 8, border: '1px solid var(--bd)' }} />}
                </div>
              ))}
            </div>
          )}
          {docsEditable && (editingDocId || data.documents.length < 5) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  if (editingDocId) {
                    await api.put(`/professionals/documents/${editingDocId}`, doc);
                    setEditingDocId(null);
                  } else {
                    await api.post('/professionals/documents', doc);
                  }
                  setDoc({ docType: 'govt_id', documentRef: '', photoData: '', consent: false });
                }, editingDocId ? t('docUpdated') : t('documentAdded'));
              }}
              style={{ display: 'grid', gap: 12 }}
            >
              <label>{t('docType')}
                <select value={doc.docType} onChange={(e) => setDoc({ ...doc, docType: e.target.value })}>
                  <option value="govt_id">{t('govtIdDoc')}</option>
                  <option value="pcc">{t('pccDoc')}</option>
                  <option value="identity">{t('identityDoc')}</option>
                  <option value="address">{t('addressDoc')}</option>
                  <option value="skill_certificate">{t('skillCertificate')}</option>
                </select>
              </label>
              <label>{t('demoReference')}<input value={doc.documentRef} onChange={(e) => setDoc({ ...doc, documentRef: e.target.value })} placeholder="e.g. Masked DL / PAN / Xerox copy" maxLength={60} /></label>
              <div style={{ display: 'grid', gap: 8 }}>
                <strong style={{ fontSize: 14, color: '#526963' }}>{t('idPhotoUpload')}</strong>
                <div className="row" style={{ gap: 8 }}>
                  {!docCameraOn && (
                    <button type="button" className="btn ghost" onClick={openDocCamera}>
                      {t('openCamera')}
                    </button>
                  )}
                  <button type="button" className="btn ghost" onClick={() => docGalleryRef.current?.click()}>
                    {t('chooseGallery')}
                  </button>
                  <input
                    ref={docGalleryRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const photoData = await compressImage(file);
                        setDoc((prev) => ({ ...prev, photoData }));
                      } catch (err) {
                        setMsg({ type: 'error', text: err.message });
                      }
                    }}
                  />
                </div>
                {docCameraOn && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <video ref={docVideoRef} autoPlay playsInline muted style={{ width: '100%', maxWidth: 360, borderRadius: 12, background: '#111' }} />
                    <div className="row" style={{ gap: 8 }}>
                      <button type="button" className="btn" onClick={captureDocPhoto}>{t('capturePhoto')}</button>
                      <button type="button" className="btn ghost" onClick={stopDocCamera}>{t('closeCamera')}</button>
                    </div>
                  </div>
                )}
                {doc.photoData && (
                  <div style={{ display: 'grid', gap: 6 }}>
                    <img src={doc.photoData} alt="ID preview" style={{ width: '100%', maxWidth: 260, maxHeight: 200, objectFit: 'contain', background: '#f3f6f4', borderRadius: 8, border: '1px solid var(--bd)' }} />
                    <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setDoc((prev) => ({ ...prev, photoData: '' }))}>{t('removePhoto')}</button>
                  </div>
                )}
              </div>
              <label className="checks"><input type="checkbox" checked={doc.consent} onChange={(e) => setDoc({ ...doc, consent: e.target.checked })} required />{t('docConsentText')}</label>
              <div className="row">
                <button className="btn ghost" disabled={!doc.consent || (!doc.photoData && doc.documentRef.trim().length < 2)}>
                  {editingDocId ? t('saveDocChanges') : t('addDocument')}
                </button>
                {editingDocId && (
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setEditingDocId(null);
                      setDoc({ docType: 'govt_id', documentRef: '', photoData: '', consent: false });
                    }}
                  >
                    {t('close')}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
        <ProfessionalLocation profile={p} onChange={load} />
        {editable && (
          <div className="card" style={{ marginTop: 14 }}>
            <h2 style={{ marginTop: 0 }}>{t('stepSubmitReview')}</h2>
            <p>{t('submitReviewNote')}</p>
            <button className="btn" disabled={!p.aadhaarLast4 || !p.aadhaarChecksumValid || !p.livePhotoCapturedAt} onClick={() => run(() => api.post('/professionals/submit'), t('submittedForReview'))}>{t('submitForVerification')}</button>
          </div>
        )}
        {p.status === 'under_review' && <VideoVerificationCard />}
      </>}
    </div>
  );
}
