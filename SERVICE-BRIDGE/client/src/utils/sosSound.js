let sharedCtx = null;
let activeTimer = null;
let activeNodes = [];
let unlockAttached = false;

function getAudioCtx() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

/**
 * Unlocks the shared Web Audio context on the first user interaction
 * so incoming Socket.IO SOS alerts can play sound reliably.
 */
export function initSosAudioUnlock() {
  if (unlockAttached || typeof window === 'undefined') return;
  unlockAttached = true;
  const unlock = () => {
    try {
      const ctx = getAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio unlock errors
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export function stopSosAlertSound() {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  activeNodes.forEach((node) => {
    try { node.stop(); } catch {}
    try { node.disconnect(); } catch {}
  });
  activeNodes = [];
}

/**
 * Plays a 5-second alternating Red Alert siren using Web Audio API.
 */
export async function playSosAlertSound() {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    stopSosAlertSound();

    const now = ctx.currentTime;
    const pulseCount = 20; // 20 x 0.25s = 5.0 seconds total
    for (let i = 0; i < pulseCount; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.25;
      const freq = i % 2 === 0 ? 920 : 640;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.23);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
      activeNodes.push(osc);
    }

    activeTimer = setTimeout(() => {
      activeNodes = [];
      activeTimer = null;
    }, 5200);
  } catch {
    // Ignore autoplay/audio restrictions cleanly
  }
}
