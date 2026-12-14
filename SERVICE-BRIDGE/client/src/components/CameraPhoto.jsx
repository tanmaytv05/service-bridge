import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';

export default function CameraPhoto({ profile, canCapture, onSaved, setMessage }) {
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
