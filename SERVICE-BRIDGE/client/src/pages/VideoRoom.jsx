import { useEffect, useRef, useState } from 'react';
import { socket } from '../socket.js';
import { useLang } from '../i18n/LanguageContext.jsx';

// STUN only. Strict networks may also need a TURN server for symmetric NATs.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };

const iconBtnStyle = (bg, fg, border) => ({
  width: 48,
  height: 48,
  minWidth: 48,
  minHeight: 48,
  padding: 0,
  borderRadius: '999px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: bg,
  color: fg,
  border: `1px solid ${border}`,
  cursor: 'pointer',
});

export default function VideoRoom({ sessionId, onEndCall }) {
  const { t } = useLang();
  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('Starting camera & mic…');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    let pc;
    let stream;
    let stopped = false;
    let chain = Promise.resolve();
    const pendingCandidates = [];

    async function handle(d) {
      if (!pc) return;
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        while (pendingCandidates.length > 0) {
          const c = pendingCandidates.shift();
          await pc.addIceCandidate(c).catch(() => {});
        }
        if (d.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('vv:signal', { sdp: pc.localDescription });
        }
      } else if (d.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(d.candidate);
        } else {
          pendingCandidates.push(d.candidate);
        }
      }
    }
    const onSignal = (d) => { chain = chain.then(() => handle(d)).catch(() => {}); };
    const onMedia = (d) => {
      if (typeof d?.micOn === 'boolean') setRemoteMicOn(d.micOn);
      if (typeof d?.camOn === 'boolean') setRemoteCamOn(d.camOn);
    };
    const onReady = async () => {
      if (!pc) return;
      socket.emit('vv:media', { micOn: true, camOn: true });
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);
      socket.emit('vv:signal', { sdp: pc.localDescription });
    };
    const onLeft = () => {
      setStatus('The other person left the interview.');
      setRemoteMicOn(true);
      setRemoteCamOn(true);
    };

    (async () => {
      if (!socket.connected) socket.connect();
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        return setStatus('Camera or microphone permission was denied.');
      }
      if (stopped) return stream.getTracks().forEach((tr) => tr.stop());
      streamRef.current = stream;
      if (localRef.current) {
        localRef.current.srcObject = stream;
      }

      pc = new RTCPeerConnection(ICE);
      stream.getTracks().forEach((tr) => {
        tr.enabled = true;
        pc.addTrack(tr, stream);
      });

      pc.ontrack = (e) => {
        if (!e.track) return;
        if (e.track.kind === 'video') {
          const el = remoteRef.current;
          if (el) {
            el.srcObject = new MediaStream([e.track]);
            el.muted = true;
            el.play().catch(() => {});
          }
        } else if (e.track.kind === 'audio') {
          const ael = remoteAudioRef.current;
          if (ael) {
            ael.srcObject = new MediaStream([e.track]);
            ael.muted = false;
            ael.volume = 1.0;
            ael.play()
              .then(() => {
                setAudioBlocked(false);
                setSpeakerOn(true);
              })
              .catch((err) => {
                if (err?.name === 'AbortError') return;
                setAudioBlocked(true);
                setSpeakerOn(false);
              });
          }
        }
        setStatus('Connected');
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('vv:signal', { candidate: e.candidate });
      };

      socket.on('vv:signal', onSignal);
      socket.on('vv:media', onMedia);
      socket.on('vv:ready', onReady);
      socket.on('vv:left', onLeft);
      socket.emit('vv:join', sessionId, (r) => {
        setStatus(r.ok ? 'Waiting for the other person…' : r.message);
        if (r.ok) socket.emit('vv:media', { micOn: true, camOn: true });
      });
    })();

    return () => {
      stopped = true;
      socket.emit('vv:leave');
      socket.off('vv:signal', onSignal);
      socket.off('vv:media', onMedia);
      socket.off('vv:ready', onReady);
      socket.off('vv:left', onLeft);
      pc?.close();
      stream?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, [sessionId]);

  const toggleMic = () => {
    const next = !micOn;
    streamRef.current?.getAudioTracks().forEach((tr) => { tr.enabled = next; });
    setMicOn(next);
    socket.emit('vv:media', { micOn: next, camOn });
  };

  const toggleCam = () => {
    const next = !camOn;
    streamRef.current?.getVideoTracks().forEach((tr) => { tr.enabled = next; });
    setCamOn(next);
    socket.emit('vv:media', { micOn, camOn: next });
  };

  const toggleSpeaker = () => {
    const ael = remoteAudioRef.current;
    if (!ael) return;
    const next = audioBlocked ? true : !speakerOn;
    ael.muted = !next;
    ael.volume = next ? 1.0 : 0;
    if (next) {
      ael.play().then(() => { setAudioBlocked(false); setSpeakerOn(true); }).catch(() => {});
    } else {
      setSpeakerOn(false);
    }
  };

  return (
    <div className="card" style={{ display: 'grid', gap: 12 }}>
      <strong>{status}</strong>
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        style={{ position: 'fixed', width: 1, height: 1, opacity: 0.01, pointerEvents: 'none' }}
      />
      <div className="grid">
        <div style={{ position: 'relative' }}>
          <video ref={remoteRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', minHeight: 180, display: 'block' }} />
          <span
            style={{
              position: 'absolute',
              left: 10,
              bottom: 10,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: remoteMicOn ? 'rgba(17, 42, 34, 0.78)' : 'rgba(180, 35, 24, 0.92)',
              color: '#FFFFFF',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              {!remoteMicOn && <line x1="2" y1="2" x2="22" y2="22" />}
            </svg>
            {remoteMicOn ? t('micOn') : t('muted')}
            {!remoteCamOn && ` · ${t('camOff')}`}
          </span>
        </div>
        <div style={{ position: 'relative' }}>
          <video ref={localRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', minHeight: 180, display: 'block' }} />
          <span
            style={{
              position: 'absolute',
              left: 10,
              bottom: 10,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: micOn ? 'rgba(17, 42, 34, 0.78)' : 'rgba(180, 35, 24, 0.92)',
              color: '#FFFFFF',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              {!micOn && <line x1="2" y1="2" x2="22" y2="22" />}
            </svg>
            {t('youLabel')} · {micOn ? t('micOn') : t('muted')}
          </span>
        </div>
      </div>
      <div className="row" style={{ gap: 12, justifyContent: 'center', alignItems: 'center' }}>
        <button
          type="button"
          onClick={toggleMic}
          title={micOn ? t('muteMic') : t('unmuteMic')}
          aria-label={micOn ? t('muteMic') : t('unmuteMic')}
          style={iconBtnStyle(micOn ? '#FFFFFF' : '#FEE4E2', micOn ? '#112A22' : '#B42318', micOn ? '#DCE5E1' : '#F5C2C0')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
            {!micOn && <line x1="2" y1="2" x2="22" y2="22" />}
          </svg>
        </button>

        <button
          type="button"
          onClick={toggleCam}
          title={camOn ? t('cameraOff') : t('cameraOn')}
          aria-label={camOn ? t('cameraOff') : t('cameraOn')}
          style={iconBtnStyle(camOn ? '#FFFFFF' : '#FEE4E2', camOn ? '#112A22' : '#B42318', camOn ? '#DCE5E1' : '#F5C2C0')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m22 8-6 4 6 4V8Z" />
            <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
            {!camOn && <line x1="2" y1="2" x2="22" y2="22" />}
          </svg>
        </button>

        <button
          type="button"
          onClick={toggleSpeaker}
          title={audioBlocked ? t('enableAudio') : speakerOn ? t('muteSpeaker') : t('unmuteSpeaker')}
          aria-label={audioBlocked ? t('enableAudio') : speakerOn ? t('muteSpeaker') : t('unmuteSpeaker')}
          style={iconBtnStyle(
            audioBlocked ? '#F59E0B' : speakerOn ? '#E6F4EE' : '#FEE4E2',
            audioBlocked ? '#112A22' : speakerOn ? '#165B43' : '#B42318',
            audioBlocked ? '#D97706' : speakerOn ? '#165B43' : '#F5C2C0'
          )}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {speakerOn && !audioBlocked ? (
              <>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </>
            ) : (
              <>
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </>
            )}
          </svg>
        </button>

        {onEndCall && (
          <button
            type="button"
            onClick={onEndCall}
            title={t('endCallTitle')}
            aria-label={t('endCallTitle')}
            style={iconBtnStyle('#B42318', '#FFFFFF', '#B42318')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
              <line x1="22" y1="2" x2="2" y2="22" />
            </svg>
          </button>
        )}
      </div>
      {audioBlocked && (
        <small style={{ textAlign: 'center', color: 'var(--mut)' }}>
          {t('tapSpeakerUnmute')}
        </small>
      )}
    </div>
  );
}
