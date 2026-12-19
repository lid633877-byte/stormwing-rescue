// Procedural WebAudio: engine drone, wind, chimes, warnings. No assets, fully offline.
let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

export function setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = m ? 0 : engineGain.gain.value; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // wind: filtered noise loop
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp).connect(windGain).connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

export function engineSound(throttle, speedRatio, flying) {
  if (!ctx || muted) { if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return; }
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + throttle * 95, t, 0.1);
  engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.05 : 0, t, 0.15);
  windGain.gain.setTargetAtTime(flying ? speedRatio * 0.06 : 0, t, 0.2);
}

function tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slide = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  ring: () => { tone(880, 0.18, 'sine', 0.14); tone(1318, 0.28, 'sine', 0.12, 0.08); },
  checkpoint: () => { tone(660, 0.15, 'triangle', 0.13); tone(990, 0.22, 'triangle', 0.11, 0.07); },
  drop: () => tone(520, 0.5, 'sine', 0.1, 0, -320),
  delivered: () => { tone(784, 0.16, 'sine', 0.14); tone(1046, 0.3, 'sine', 0.13, 0.1); },
  miss: () => tone(220, 0.3, 'square', 0.05, 0, -60),
  warning: () => { tone(1174, 0.12, 'square', 0.045); tone(1174, 0.12, 'square', 0.045, 0.16); },
  touchdown: () => { tone(90, 0.35, 'sine', 0.22, 0, -40); tone(523, 0.25, 'triangle', 0.1, 0.12); },
  crash: () => { tone(70, 0.7, 'sawtooth', 0.2, 0, -45); tone(160, 0.5, 'square', 0.08, 0.02, -110); },
  click: () => tone(740, 0.06, 'triangle', 0.07),
  unlock: () => { tone(587, 0.16, 'triangle', 0.12); tone(880, 0.16, 'triangle', 0.12, 0.11); tone(1174, 0.34, 'triangle', 0.13, 0.22); },
  thunder: () => tone(48, 1.1, 'sawtooth', 0.1, 0, -18),
};
