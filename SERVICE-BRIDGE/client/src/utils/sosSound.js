/**
 * Plays a short 3-tone emergency alert chime using the browser Web Audio API.
 * Safe no-op if audio autoplay is blocked or Web Audio is unavailable.
 */
export function playSosAlertSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const tones = [880, 660, 880, 660, 960];
    const now = ctx.currentTime;

    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.18;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.17);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1300);
  } catch {
    // Ignore autoplay/audio restrictions cleanly
  }
}
