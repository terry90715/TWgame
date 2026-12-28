// ============================================================
// UNIFIED CHARACTER ANIMATOR (Shared by Mada, Dog, Deer & ALL NPCs!)
// Foot-anchored breathing scaleY <= 2% (0.018), 0.15s damping return,
// gait bounce/lean/footfall squash+dust, Paper-Mario scaleX flip,
// plus reserved `parts` slot (head/body/legs/tail) for future split-part PNGs.
// ============================================================
export const ANIM_CONFIG = {
  breathAmpMax: 0.018,    // Strictly <= 1.8% Cozy Grove foot-anchored scaleY (zero uniform zoom!)
  dampReturnSec: 0.15,    // ~0.15s critically-damped return to neutral when stopping
  dampTau: 0.05,          // 1 - exp(-0.15 / 0.05) = 95% settled in 0.15s
  flipSpeed: 15.0,        // Paper-Mario card-flip angular speed
  stepFreqMada: 11.6,     // ~1.85 Hz stride cycle
  stepFreqDog: 13.8,      // ~2.20 Hz lively dog trot
  stepFreqDeer: 8.6,      // Gentle meadow graze walk
  waveFreqNpc: 3.1        // Warm beckoning nod/wave cadence
};
window.__MADOU_ANIM_SPEC__ = ANIM_CONFIG;

export class CharacterAnimator {
  constructor(opts = {}) {
    this.state = opts.initialState || 'idle';
    this.dir = opts.dir || 1;
    this.flipScaleX = this.dir;
    this.phaseOffset = opts.phaseOffset ?? Math.random() * Math.PI * 2;
    this.stepFreq = opts.stepFreq ?? ANIM_CONFIG.stepFreqMada;
    this.breathFreq = opts.breathFreq ?? 2.35;
    this.breathAmp = Math.min(ANIM_CONFIG.breathAmpMax, opts.breathAmp ?? 0.015);
    this.bobAmp = opts.bobAmp ?? 4.2;
    this.leanAmp = opts.leanAmp ?? 0.055;
    this.squashAmp = opts.squashAmp ?? 0.02;
    // Reserved split-part rig & sprite-sheet frame slots for future Flow green/blue-screen sheets
    this.parts = { head: null, body: null, legs: null, tail: null, ...(opts.parts || {}) };
    this.sheetSlot = { key: null, frameIdx: 0, timer: 0 };

    this.moveBlend = 0;
    this.waveBlend = 0;
    this.raftBlend = 0;
    this.walkPhase = 0;
    this.prevStepSign = 1;
    this.landingSquash = 0;
    this.clock = this.phaseOffset;

    this.pose = { scaleX: this.dir, scaleY: 1, yOffsetPx: 0, tiltRad: 0, walkPhase: 0, moveBlend: 0, frameIdx: 0 };
  }

  advanceSheetFrame(dt, sheetInfo, speedMult = 1) {
    if (!sheetInfo || !sheetInfo.frames || sheetInfo.frames <= 1) {
      this.sheetSlot.key = null;
      this.sheetSlot.frameIdx = 0;
      this.sheetSlot.timer = 0;
      return 0;
    }
    const skey = sheetInfo.src || sheetInfo.action || 'sheet';
    if (this.sheetSlot.key !== skey) {
      this.sheetSlot.key = skey;
      this.sheetSlot.frameIdx = Math.floor(this.phaseOffset * 3) % sheetInfo.frames;
      this.sheetSlot.timer = 0;
    }
    const fps = (sheetInfo.fps || 10) * Math.max(0.15, speedMult);
    this.sheetSlot.timer += dt;
    const step = 1 / Math.max(1, fps);
    if (this.sheetSlot.timer >= step) {
      const adv = Math.floor(this.sheetSlot.timer / step);
      this.sheetSlot.timer -= adv * step;
      if (sheetInfo.loop !== false) {
        this.sheetSlot.frameIdx = (this.sheetSlot.frameIdx + adv) % sheetInfo.frames;
      } else {
        this.sheetSlot.frameIdx = Math.min(sheetInfo.frames - 1, this.sheetSlot.frameIdx + adv);
      }
    }
    return this.sheetSlot.frameIdx;
  }

  update(dt, opts = {}) {
    const nextState = opts.state || this.state || 'idle';
    this.state = nextState;
    if (opts.dir === 1 || opts.dir === -1) this.dir = opts.dir;
    const burst = opts.burst || 0;
    const speedRatio = opts.speedRatio ?? 1;
    const emotion = opts.emotion || 'normal'; // 'normal' | 'curious' | 'happy'

    this.clock += dt;
    if (opts.sheetInfo) this.advanceSheetFrame(dt, opts.sheetInfo, opts.sheetSpeed ?? 1);

    // 0.15s smooth exponential damping (zero instant pops!)
    const damp = 1 - Math.exp(-dt / ANIM_CONFIG.dampTau);
    const targetMove = nextState === 'move' ? 1 : 0;
    const targetWave = nextState === 'wave' ? 1 : 0;
    const targetRaft = nextState === 'raft' ? 1 : 0;

    this.moveBlend += (targetMove - this.moveBlend) * damp;
    this.waveBlend += (targetWave - this.waveBlend) * damp;
    this.raftBlend += (targetRaft - this.raftBlend) * damp;
    if (this.moveBlend < 0.004) this.moveBlend = 0;
    if (this.waveBlend < 0.004) this.waveBlend = 0;
    if (this.raftBlend < 0.004) this.raftBlend = 0;

    // Paper-Mario horizontal card-flip easing
    this.flipScaleX += (this.dir - this.flipScaleX) * Math.min(1, dt * ANIM_CONFIG.flipSpeed);
    if (Math.abs(this.flipScaleX) < 0.14) this.flipScaleX = this.dir >= 0 ? 0.14 : -0.14;

    if (this.moveBlend > 0.05) {
      const freq = this.stepFreq * (0.75 + 0.25 * speedRatio) + burst * 8.0;
      this.walkPhase += dt * freq * Math.max(0.25, this.moveBlend);
      const curSign = Math.sin(this.walkPhase) >= 0 ? 1 : -1;
      if (curSign !== this.prevStepSign && this.moveBlend > 0.35) {
        this.landingSquash = 1.0;
        if (typeof opts.onFootstep === 'function') opts.onFootstep();
      }
      this.prevStepSign = curSign;
    } else {
      const rem = this.walkPhase % Math.PI;
      if (rem > 0.01 && rem < Math.PI - 0.01) {
        this.walkPhase += (rem < Math.PI / 2 ? -rem : Math.PI - rem) * damp;
      }
    }
    this.landingSquash = Math.max(0, this.landingSquash - dt * 7.2);

    const idleWeight = Math.max(0, 1 - this.moveBlend - this.raftBlend);
    const stride = Math.sin(this.walkPhase);

    // Foot-anchored Cozy Grove breathing: scaleY ONLY, strictly <= 1.8% (NEVER uniform scaleX zoom!)
    const breathY = Math.sin(this.clock * this.breathFreq) * this.breathAmp * (idleWeight + this.raftBlend * 0.7);
    const footSquashY = (-this.landingSquash * this.squashAmp + Math.abs(stride) * (this.squashAmp * 0.8)) * this.moveBlend;
    const scaleY = 1 + breathY + footSquashY;

    // Subtle footfall width compensation ONLY during active foot impact (zero idle scaleX zoom!)
    const impactStretchX = 1 + this.landingSquash * 0.016 * this.moveBlend;
    const scaleX = this.flipScaleX * impactStretchX;

    // Gait bounce + wave beckoning nod + calm raft water bob + dog emotion micro-motions
    const moveBob = -Math.abs(stride) * (this.bobAmp + burst * 2.6) * this.moveBlend;
    const waveBob = -Math.abs(Math.sin(this.clock * ANIM_CONFIG.waveFreqNpc)) * 2.0 * this.waveBlend;
    const raftBob = Math.sin(this.clock * 2.3) * 2.2 * this.raftBlend;
    const happyHop = emotion === 'happy' ? -Math.abs(Math.sin(this.clock * 11.5)) * 5.2 * idleWeight : 0;
    const yOffsetPx = moveBob + waveBob + raftBob + happyHop;

    const moveLean = (stride * this.leanAmp + 0.016 * this.moveBlend) * this.dir * this.moveBlend;
    const waveTilt = Math.sin(this.clock * ANIM_CONFIG.waveFreqNpc) * 0.055 * this.waveBlend;
    const idleSway = Math.sin(this.clock * 1.45) * 0.009 * idleWeight * (1 - this.waveBlend);
    const raftTilt = Math.sin(this.clock * 1.75) * 0.024 * this.raftBlend;
    const curiousTilt = emotion === 'curious' ? Math.sin(this.clock * 4.2) * 0.065 * idleWeight : 0;
    const tiltRad = moveLean + waveTilt + idleSway + raftTilt + curiousTilt;

    this.pose = { scaleX, scaleY, yOffsetPx, tiltRad, walkPhase: this.walkPhase, moveBlend: this.moveBlend,
      warpPhase: this.walkPhase, warpAmp: this.moveBlend, clock: this.clock,
      breathPhase: this.clock * this.breathFreq, idleWeight, waveBlend: this.waveBlend, raftBlend: this.raftBlend,
      emotion, frameIdx: this.sheetSlot.frameIdx };
    return this.pose;
  }

  getPartTransform(partName) {
    const p = this.pose;
    if (partName === 'head') return { tiltRad: p.tiltRad * 1.25, yOffsetPx: p.yOffsetPx * 1.1 };
    if (partName === 'tail') return { tiltRad: Math.sin(this.clock * 9.5) * (0.18 + 0.14 * p.moveBlend) };
    if (partName === 'legs') return { walkPhase: this.walkPhase, moveBlend: p.moveBlend };
    return { tiltRad: p.tiltRad, yOffsetPx: p.yOffsetPx, scaleY: p.scaleY };
  }
}
