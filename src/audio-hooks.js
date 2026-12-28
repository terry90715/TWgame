// ============================================================
// 1620s DAOFENG SOUNDSCAPE & INTERACTIVE AUDIO ENGINE
// Conforms to soul/audio-and-cost.md:
// - Mobile-safe unlock strictly on first user gesture
// - One-tap mute persistence (localStorage)
// - Spatial bamboo breeze + creek water ambiance
// - Organic handcrafted SFX (Saguyi ring chime, raft splash, dog bark, paper flip)
// - Hot-plug external Flow Music BGM slot (manifest.audio.bgm) with zero 404s
// ============================================================
const MUTE_KEY = 'madou1620s_muted';

const AUDIO_STATE = {
  unlocked: false,
  muted: false,
  waterMix: 0,
  bgmSrc: null,
  recentEvents: [],
  hooks: [
    'amb_village', 'amb_creek',
    'sfx_ui_tap', 'sfx_page_flip', 'sfx_mada_step', 'sfx_raft_splash',
    'sfx_gloss_unlock', 'vo_npc_greet', 'vo_dog_bark',
  ],
};

try {
  AUDIO_STATE.muted = localStorage.getItem(MUTE_KEY) === '1';
} catch (_) { /* ignore storage restrictions */ }

let actx = null;
let masterGain = null;
let windGain = null;
let waterGain = null;
let noiseBuf = null;
let bgmEl = null;
let stepCounter = 0;

function createNoiseBuffer(ctx) {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 0.9));
  }
  return buf;
}

function initAudioGraph() {
  if (actx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  try {
    actx = new Ctx();
    masterGain = actx.createGain();
    masterGain.gain.value = AUDIO_STATE.muted ? 0 : 0.72;
    masterGain.connect(actx.destination);

    noiseBuf = createNoiseBuffer(actx);

    // 1. Soft Coastal Bamboo Breeze Loop
    const windSrc = actx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = actx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;
    const windLfo = actx.createOscillator();
    const windLfoGain = actx.createGain();
    windLfo.frequency.value = 0.14;
    windLfoGain.gain.value = 95;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windGain = actx.createGain();
    windGain.gain.value = 0.036;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();
    windLfo.start();

    // 2. Spatial Wanli Creek / Daofeng Lagoon Lapping Water Loop
    const waterSrc = actx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;
    const waterFilter = actx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 880;
    waterFilter.Q.value = 1.8;
    const waterLfo = actx.createOscillator();
    const waterLfoGain = actx.createGain();
    waterLfo.frequency.value = 0.32;
    waterLfoGain.gain.value = 220;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterFilter.frequency);
    waterGain = actx.createGain();
    waterGain.gain.value = 0.006;
    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(masterGain);
    waterSrc.start();
    waterLfo.start();
    return true;
  } catch (_) {
    return false;
  }
}

export function attachBgmFromManifest(manifest) {
  const src = manifest && manifest.audio && manifest.audio.bgm;
  if (!src || AUDIO_STATE.bgmSrc === src) return;
  AUDIO_STATE.bgmSrc = src;
  try {
    bgmEl = new Audio(src);
    bgmEl.loop = true;
    bgmEl.volume = AUDIO_STATE.muted ? 0 : 0.38;
  } catch (_) { bgmEl = null; }
}

export function unlockAudioOnFirstGesture() {
  if (!AUDIO_STATE.unlocked) {
    AUDIO_STATE.unlocked = true;
  }
  if (!actx) initAudioGraph();
  if (actx && actx.state === 'suspended') {
    actx.resume().catch(() => {});
  }
  if (bgmEl && !AUDIO_STATE.muted && bgmEl.paused) {
    bgmEl.play().catch(() => {});
  }
}

export function isAudioMuted() {
  return AUDIO_STATE.muted;
}

export function setAudioMuted(muted) {
  AUDIO_STATE.muted = Boolean(muted);
  try { localStorage.setItem(MUTE_KEY, AUDIO_STATE.muted ? '1' : '0'); } catch (_) {}
  if (masterGain && actx) {
    masterGain.gain.setTargetAtTime(AUDIO_STATE.muted ? 0 : 0.72, actx.currentTime, 0.06);
  }
  if (bgmEl) {
    bgmEl.volume = AUDIO_STATE.muted ? 0 : 0.38;
    if (AUDIO_STATE.muted) bgmEl.pause();
    else if (AUDIO_STATE.unlocked) bgmEl.play().catch(() => {});
  }
}

export function updateAudioEnvironment(waterProximity = 0, inWater = false) {
  const targetMix = inWater ? 1.0 : Math.max(0, Math.min(1, waterProximity));
  AUDIO_STATE.waterMix = targetMix;
  if (!actx || !waterGain || !windGain || AUDIO_STATE.muted) return;
  const now = actx.currentTime;
  waterGain.gain.setTargetAtTime(0.005 + targetMix * 0.044, now, 0.25);
  windGain.gain.setTargetAtTime(0.036 - targetMix * 0.01 + (inWater ? 0.012 : 0), now, 0.25);
}

function playNoiseBurst(dur, freqStart, freqEnd, q, peakGain) {
  if (!actx || !noiseBuf || !masterGain) return;
  const now = actx.currentTime;
  const src = actx.createBufferSource();
  src.buffer = noiseBuf;
  const flt = actx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.value = q;
  flt.frequency.setValueAtTime(freqStart, now);
  flt.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.02, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(flt); flt.connect(g); g.connect(masterGain);
  src.start(now, Math.random() * 1.1, dur + 0.02);
}

function playTone(freqStart, freqEnd, dur, type, peakGain, delay = 0) {
  if (!actx || !masterGain) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.016, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function emitAudioEvent(hookId, meta = null) {
  AUDIO_STATE.recentEvents.push({ hookId, meta, t: performance.now() });
  if (AUDIO_STATE.recentEvents.length > 24) AUDIO_STATE.recentEvents.shift();
  if (AUDIO_STATE.muted || !AUDIO_STATE.unlocked) return;
  if (!actx) initAudioGraph();
  if (!actx || actx.state !== 'running') return;

  if (hookId === 'sfx_mada_step') {
    stepCounter++;
    playNoiseBurst(0.055, 680 + Math.random() * 160, 320, 2.2, 0.032);
    // Subtle authentic Saguyi (薩鼓宜) tiny iron-ring chime on every 3rd stride
    if (stepCounter % 3 === 0) {
      const f = 2580 + Math.random() * 180;
      playTone(f, f * 1.01, 0.075, 'sine', 0.012);
      playTone(f * 1.52, f * 1.5, 0.055, 'sine', 0.006, 0.01);
    }
  } else if (hookId === 'sfx_raft_splash') {
    playNoiseBurst(0.26, 980, 340, 1.5, 0.095);
    playTone(230, 145, 0.11, 'triangle', 0.048);
  } else if (hookId === 'vo_dog_bark') {
    playTone(440, 620, 0.055, 'triangle', 0.055);
    playTone(610, 330, 0.075, 'triangle', 0.05, 0.045);
    playNoiseBurst(0.06, 1200, 650, 2.5, 0.024);
  } else if (hookId === 'sfx_page_flip') {
    playNoiseBurst(0.16, 1500, 2700, 1.8, 0.055);
  } else if (hookId === 'sfx_gloss_unlock') {
    // Warm pentatonic wooden chime (D5 -> A5)
    playTone(587.3, 587.3, 0.22, 'triangle', 0.052, 0);
    playTone(880.0, 880.0, 0.30, 'sine', 0.046, 0.09);
  } else if (hookId === 'vo_npc_greet') {
    playTone(440, 493.9, 0.13, 'triangle', 0.036);
  } else if (hookId === 'sfx_ui_tap') {
    playTone(480, 260, 0.038, 'triangle', 0.032);
  }
}

window.__MADOU_AUDIO_HOOKS__ = AUDIO_STATE;
