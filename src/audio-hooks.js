// ============================================================
// 1620s DAOFENG SOUNDSCAPE & INTERACTIVE AUDIO ENGINE
// Calibrated for BOTH mobile speakers & headphones:
// - Global touchstart/click/pointerdown iOS Safari unlock + audioSession='playback'
// - DynamicsCompressor safety limiter (clear on phone speakers, zero clipping)
// - Spatial coastal bamboo breeze + creek water ambiance + gentle pentatonic chime
// - Handcrafted SFX (Saguyi ring, raft splash, dog bark, paper flip, unlock motif)
// - Hot-plug external Flow Music BGM slot (manifest.audio.bgm) with zero 404s
// ============================================================
const MUTE_KEY = 'madou1620s_muted';

const AUDIO_STATE = {
  unlocked: false,
  muted: false,
  waterMix: 0,
  bgmSrc: null,
  ctxState: 'uninitialized',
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
let motifTimer = null;

// Pentatonic D-major / Taiwan folk scale (D4, E4, F#4, A4, B4, D5, E5, A5)
const FOLK_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 880.0];

function createNoiseBuffer(ctx) {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.995 * b0 + white * 0.04;
    b1 = 0.980 * b1 + white * 0.05;
    b2 = 0.930 * b2 + white * 0.07;
    out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.28) * 1.1));
  }
  return buf;
}

function scheduleGentleFolkPhrase() {
  if (!actx || !masterGain || AUDIO_STATE.muted || !AUDIO_STATE.unlocked || bgmEl) return;
  if (actx.state !== 'running') return;
  const i0 = Math.floor(Math.random() * 5);
  const f1 = FOLK_NOTES[i0];
  const f2 = FOLK_NOTES[Math.min(FOLK_NOTES.length - 1, i0 + 2)];
  const f3 = FOLK_NOTES[Math.min(FOLK_NOTES.length - 1, i0 + (Math.random() < 0.5 ? 3 : 1))];
  // Soft bamboo-kalimba pluck + breathy flute harmonic
  playTone(f1, f1, 0.55, 'triangle', 0.085, 0.0);
  playTone(f2, f2, 0.65, 'sine', 0.072, 0.42);
  if (Math.random() < 0.65) playTone(f3, f3, 0.78, 'sine', 0.058, 0.92);
}

function initAudioGraph() {
  if (actx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  try {
    // Allow iOS 17+ Safari to output audio through speaker even when side silent switch is on
    if (navigator.audioSession && 'type' in navigator.audioSession) {
      try { navigator.audioSession.type = 'playback'; } catch (_) {}
    }
    actx = new Ctx();
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.connect(actx.destination);

    masterGain = actx.createGain();
    masterGain.gain.value = AUDIO_STATE.muted ? 0 : 0.95;
    masterGain.connect(comp);

    noiseBuf = createNoiseBuffer(actx);

    // 1. Coastal Bamboo Breeze (mid-band 580-920 Hz so clearly audible on phone speakers!)
    const windSrc = actx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = actx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 680;
    windFilter.Q.value = 1.25;
    const windLfo = actx.createOscillator();
    const windLfoGain = actx.createGain();
    windLfo.frequency.value = 0.16;
    windLfoGain.gain.value = 180;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windGain = actx.createGain();
    windGain.gain.value = 0.11;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();
    windLfo.start();

    // 2. Spatial Wanli Creek / Daofeng Lagoon Babbling Water (1100-1850 Hz speaker sweet-spot)
    const waterSrc = actx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;
    const waterFilter = actx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1350;
    waterFilter.Q.value = 1.6;
    const waterLfo = actx.createOscillator();
    const waterLfoGain = actx.createGain();
    waterLfo.frequency.value = 0.36;
    waterLfoGain.gain.value = 340;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterFilter.frequency);
    waterGain = actx.createGain();
    waterGain.gain.value = 0.025;
    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(masterGain);
    waterSrc.start();
    waterLfo.start();

    // Gentle acoustic folk motif every 5.5s until an external Flow Music BGM is attached
    if (!motifTimer) {
      motifTimer = setInterval(scheduleGentleFolkPhrase, 5500);
    }
    AUDIO_STATE.ctxState = actx.state;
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
    bgmEl.volume = AUDIO_STATE.muted ? 0 : 0.45;
  } catch (_) { bgmEl = null; }
}

export function unlockAudioOnFirstGesture() {
  const wasUnlocked = AUDIO_STATE.unlocked;
  AUDIO_STATE.unlocked = true;
  if (!actx) initAudioGraph();
  if (actx) {
    // Play a 1-sample silent trigger to force iOS WebKit hardware audio unlock synchronously
    try {
      const tiny = actx.createBuffer(1, 1, 22050);
      const s = actx.createBufferSource();
      s.buffer = tiny;
      s.connect(actx.destination);
      s.start(0);
    } catch (_) {}
    if (actx.state === 'suspended') {
      actx.resume().then(() => {
        AUDIO_STATE.ctxState = actx.state;
        if (!wasUnlocked && !AUDIO_STATE.muted && !bgmEl) {
          setTimeout(scheduleGentleFolkPhrase, 350);
        }
      }).catch(() => {});
    } else {
      AUDIO_STATE.ctxState = actx.state;
      if (!wasUnlocked && !AUDIO_STATE.muted && !bgmEl) {
        setTimeout(scheduleGentleFolkPhrase, 350);
      }
    }
  }
  if (bgmEl && !AUDIO_STATE.muted && bgmEl.paused) {
    bgmEl.play().catch(() => {});
  }
}

// Auto-unlock on ANY first touch/click/key anywhere on the page (essential for iOS/Android mobile!)
['touchstart', 'pointerdown', 'click', 'keydown'].forEach(ev => {
  window.addEventListener(ev, unlockAudioOnFirstGesture, { capture: true, passive: true });
});

export function isAudioMuted() {
  return AUDIO_STATE.muted;
}

export function setAudioMuted(muted) {
  AUDIO_STATE.muted = Boolean(muted);
  try { localStorage.setItem(MUTE_KEY, AUDIO_STATE.muted ? '1' : '0'); } catch (_) {}
  if (masterGain && actx) {
    masterGain.gain.setTargetAtTime(AUDIO_STATE.muted ? 0 : 0.95, actx.currentTime, 0.05);
  }
  if (bgmEl) {
    bgmEl.volume = AUDIO_STATE.muted ? 0 : 0.45;
    if (AUDIO_STATE.muted) bgmEl.pause();
    else if (AUDIO_STATE.unlocked) bgmEl.play().catch(() => {});
  }
}

export function updateAudioEnvironment(waterProximity = 0, inWater = false) {
  const targetMix = inWater ? 1.0 : Math.max(0, Math.min(1, waterProximity));
  AUDIO_STATE.waterMix = targetMix;
  if (!actx || !waterGain || !windGain || AUDIO_STATE.muted) return;
  const now = actx.currentTime;
  waterGain.gain.setTargetAtTime(0.022 + targetMix * 0.14, now, 0.25);
  windGain.gain.setTargetAtTime(0.11 - targetMix * 0.025 + (inWater ? 0.03 : 0), now, 0.25);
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
  flt.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), now + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.018, dur * 0.22));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(flt); flt.connect(g); g.connect(masterGain);
  src.start(now, Math.random() * 1.0, dur + 0.02);
}

function playTone(freqStart, freqEnd, dur, type, peakGain, delay = 0) {
  if (!actx || !masterGain) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t0 + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, dur * 0.2));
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
  if (!actx) return;
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  AUDIO_STATE.ctxState = actx.state;

  if (hookId === 'sfx_mada_step') {
    stepCounter++;
    playNoiseBurst(0.065, 920 + Math.random() * 200, 480, 1.8, 0.14);
    // Authentic Saguyi (薩鼓宜) crisp tiny iron-ring chime on every 2nd stride
    if (stepCounter % 2 === 0) {
      const f = 2480 + Math.random() * 220;
      playTone(f, f * 1.01, 0.095, 'sine', 0.085);
      playTone(f * 1.52, f * 1.5, 0.075, 'sine', 0.042, 0.012);
    }
  } else if (hookId === 'sfx_raft_splash') {
    playNoiseBurst(0.32, 1350, 480, 1.4, 0.34);
    playTone(280, 175, 0.14, 'triangle', 0.18);
  } else if (hookId === 'vo_dog_bark') {
    playTone(480, 720, 0.065, 'triangle', 0.26);
    playTone(700, 380, 0.095, 'triangle', 0.24, 0.05);
    playNoiseBurst(0.08, 1500, 820, 2.2, 0.12);
  } else if (hookId === 'sfx_page_flip') {
    playNoiseBurst(0.20, 1750, 3100, 1.5, 0.24);
  } else if (hookId === 'sfx_gloss_unlock') {
    // Clear warm pentatonic wooden chime (D5 -> A5)
    playTone(587.33, 587.33, 0.28, 'triangle', 0.24, 0);
    playTone(880.0, 880.0, 0.42, 'sine', 0.22, 0.10);
  } else if (hookId === 'vo_npc_greet') {
    playTone(493.88, 587.33, 0.16, 'triangle', 0.16);
  } else if (hookId === 'sfx_ui_tap') {
    playTone(540, 310, 0.048, 'triangle', 0.16);
  }
}

window.__MADOU_AUDIO_HOOKS__ = AUDIO_STATE;
