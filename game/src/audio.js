// audio.js: tiny WebAudio bleeps — no audio files, everything is synthesised.
// The context is created on the first user gesture, so it never blocks load.

export function createAudio() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  const sounds = {
    click: () => tone(660, 0.06, 'square', 0.05),
    scanStart: () => { tone(440, 0.15, 'sine', 0.1, 880); },
    scan: () => { tone(880, 0.12, 'sine', 0.1); tone(1320, 0.18, 'sine', 0.07); },
    harvest: () => tone(220, 0.1, 'triangle', 0.08, 330),
    pickup: () => { tone(990, 0.07, 'sine', 0.1); tone(1480, 0.1, 'sine', 0.08); },
    artifact: () => { tone(523, 0.15, 'sine', 0.12); tone(784, 0.15, 'sine', 0.12); tone(1046, 0.35, 'sine', 0.12); },
    launch: () => tone(180, 0.5, 'sawtooth', 0.06, 720),
    dock: () => { tone(392, 0.12, 'sine', 0.1); tone(523, 0.2, 'sine', 0.1); },
    error: () => tone(140, 0.2, 'square', 0.07),
    buy: () => { tone(784, 0.08, 'square', 0.06); tone(1046, 0.12, 'square', 0.06); },
  };
  return {
    play(name) { if (sounds[name]) sounds[name](); },
    unlock() { ensure(); },
    setMuted(m) { muted = m; },
    isMuted() { return muted; },
  };
}
