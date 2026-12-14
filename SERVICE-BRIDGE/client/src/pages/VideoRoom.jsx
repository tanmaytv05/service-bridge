import { useEffect, useRef, useState } from 'react';
import { socket } from '../socket.js';
import { useLang } from '../i18n/LanguageContext.jsx';

// STUN only. Strict networks may also need a TURN server for symmetric NATs.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };

export default function VideoRoom({ sessionId, onEndCall }) {
  const { t } = useLang();
  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('Starting camera & mic…');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    let pc;
    let stream;
    let stopped = false;
    let chain = Promise.resolve();
    const remoteStream = new MediaStream();
    const remoteAudioStream = new MediaStream();

    if (remoteRef.current) remoteRef.current.srcObject = remoteStream;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteAudioStream;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
    }

    async function handle(d) {
      if (!pc) return;
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('vv:signal', { sdp: pc.localDescription });
        }
      } else if (d.candidate) {
        await pc.addIceCandidate(d.candidate);
      }
    }
    const onSignal = (d) => { chain = chain.then(() => handle(d)).catch(() => {}); };
    const onReady = async () => {
      if (!pc) return;
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);
      socket.emit('vv:signal', { sdp: pc.localDescription });
    };
    const onLeft = () => setStatus('The other person left the interview.');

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
        if (e.track) {
          if (!remoteStream.getTracks().some((tr) => tr.id === e.track.id)) {
            remoteStream.addTrack(e.track);
          }
          if (e.track.kind === 'audio' && !remoteAudioStream.getTracks().some((tr) => tr.id === e.track.id)) {
            remoteAudioStream.addTrack(e.track);
          }
        }
        if (remoteRef.current) {
          if (remoteRef.current.srcObject !== remoteStream) remoteRef.current.srcObject = remoteStream;
          remoteRef.current.muted = true; // audio plays through dedicated remoteAudioRef to avoid autoplay/track-reset mute
          remoteRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current) {
          if (remoteAudioRef.current.srcObject !== remoteAudioStream) remoteAudioRef.current.srcObject = remoteAudioStream;
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.volume = 1.0;
          remoteAudioRef.current.play().then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true));
        }
        setStatus('Connected');
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('vv:signal', { candidate: e.candidate });
      };

      socket.on('vv:signal', onSignal);
      socket.on('vv:ready', onReady);
      socket.on('vv:left', onLeft);
      socket.emit('vv:join', sessionId, (r) => setStatus(r.ok ? 'Waiting for the other person…' : r.message));
    })();

    return () => {
      stopped = true;
      socket.emit('vv:leave');
      socket.off('vv:signal', onSignal);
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
  };

  const toggleCam = () => {
    const next = !camOn;
    streamRef.current?.getVideoTracks().forEach((tr) => { tr.enabled = next; });
    setCamOn(next);
  };

  const enableSpeaker = () => {
    const el = remoteAudioRef.current || remoteRef.current;
    if (!el) return;
    el.muted = false;
    el.volume = 1.0;
    el.play().then(() => setAudioBlocked(false)).catch(() => {});
  };

  return (
    <div className="card" style={{ display: 'grid', gap: 10 }}>
      <strong>{status}</strong>
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
      <div className="grid">
        <video ref={remoteRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', minHeight: 160 }} />
        <video ref={localRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', minHeight: 160 }} />
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className={micOn ? 'btn ghost' : 'btn'} onClick={toggleMic}>
          {micOn ? t('muteMic') : t('unmuteMic')}
        </button>
        <button type="button" className={camOn ? 'btn ghost' : 'btn'} onClick={toggleCam}>
          {camOn ? t('cameraOff') : t('cameraOn')}
        </button>
        <button type="button" className={audioBlocked ? 'btn' : 'btn ghost'} onClick={enableSpeaker}>
          {audioBlocked ? t('enableAudio') : 'Speaker On'}
        </button>
        {onEndCall && (
          <button
            type="button"
            className="btn"
            style={{ background: '#b42318', borderColor: '#b42318' }}
            onClick={onEndCall}
          >
            End Call
          </button>
        )}
      </div>
      <small>This interview is not recorded. Ensure your microphone and speaker volume are turned up.</small>
    </div>
  );
}
