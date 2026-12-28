import { ANIM_CONFIG, CharacterAnimator } from './animator.js';

export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d');

export const STORAGE_KEY = 'madou_1620s_fieldbook_v3';
export const URL_PARAMS = new URLSearchParams(window.location.search);
export const DEBUG_UNLOCK_ALL = URL_PARAMS.get('debug') === '1';
export const FRESH_START = URL_PARAMS.get('fresh') === '1';

export const TW = 72;
export const TH = 36;

export const sprites = {};
export const staticObjects = [];
export const wildlife = [];
export const waterRipples = [];
export const dustPuffs = [];
export const inkSparkles = [];

export const RACE_START = { gx: 31.2, gy: 52.0 };
export const RACE_END   = { gx: 37.6, gy: 50.8 };

export const cam = {
  x: 0, y: 0, targetX: 0, targetY: 0,
  zoom: 0.94, targetZoom: 0.94,
  safeOffsetY: 0, targetSafeOffsetY: 0,
  vx: 0, vy: 0,
  manualPan: false
};

export const player = {
  gx: 43.2, gy: 39.0,
  path: [],
  dir: 1,
  speed: 7.4,
  inWater: false,
  raftTransition: 0,
  dogLeap: 0,          // Animated arc of black dog jumping onto raft bow
  dogLeapGx: 43.2,
  dogLeapGy: 39.0,
  moveAngle: 0,        // Screen movement angle for V-shaped water wake
  hasMoved: false,
  moving: false,
  walkFrameIdx: 0,
  idleTimer: 0,
  idlePose: 'normal',
  idlePoseTimer: 0,
  tapMarker: null,
  anim: new CharacterAnimator({ stepFreq: ANIM_CONFIG.stepFreqMada, breathAmp: 0.014, bobAmp: 3.2, leanAmp: 0.045, squashAmp: 0.02 })
};

export const dog = {
  gx: 41.9, gy: 39.8,
  vx: 0, vy: 0,        // Smooth damped spring velocity!
  dir: 1,
  moving: false,
  sitting: false,
  emotion: 'normal',   // 'normal' | 'curious' | 'happy'
  emotionTimer: 0,
  anim: new CharacterAnimator({ stepFreq: ANIM_CONFIG.stepFreqDog, breathFreq: 2.9, breathAmp: 0.015, bobAmp: 3.4, leanAmp: 0.05, squashAmp: 0.02 })
};

// First-30s No-Tutorial Onboarding & Main-Line Micro-Feedback State
export const introCue = {
  active: true,
  phase: 'trot_out',   // 'trot_out' -> 'wait_turn' -> 'done'
  timer: 0,
  targetGx: 45.6,
  targetGy: 42.6,
  deerRewardShown: false,
  wanliBankHintShown: false,
  wanliWaterAlertShown: false,
  pendingDeliveryToast: false
};

export function defaultState() {
  return {
    phase: 1,
    unlockedLandmarks: [],
    interviewedLandmarks: [],
    unlockedGlossary: [],
    acceptedQuests: [],
    completedQuests: [],
    ferryBriefed: false,
    deerPitFound: false,
    shipsSeen: false
  };
}

// Shared mutable runtime state across ES modules
export const G = {
  GRID: 84,
  MANIFEST: null,
  WORLD: null,
  GLOSSARY: null,
  assetsReady: false,
  waterGrid: [],
  shorelineChains: [],
  cropPatches: [],
  reedClusters: [],
  vellumPattern: null,
  terrainCache: null,
  tracingHitTargets: [],
  viewW: 390,
  viewH: 844,
  dpr: Math.min(window.devicePixelRatio || 1, 1.5),
  state: defaultState(),
  tracingMode: false,
  tracingAlpha: 0,
  activeNpc: null,
  pendingNpcDialogue: null,
  briefingMode: false,
  deliveryCtaLmId: null,
  activeDialogueLines: [],
  activeDialogueIndex: 0,
  restoreDialogueAfterGloss: false,
  activeTab: 'postcards',
  selectedPostcardId: null,
  postcardFlipped: false,
  showLockedGlossaryDrawer: false,
  raceState: 'idle',
  racePlayerProg: 0,
  racePlayerSmooth: 0,
  raceRivalProg: 0,
  raceRivalPhase: 0,
  raceBurst: 0,
  raceRivalOrig: null,
  toastAction: null,
  toastPriority: 'normal',
  lastTime: performance.now(),
  elapsed: 0,
};

export function loadState() {
  if (FRESH_START) {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    G.state = defaultState();
    return;
  }
  if (DEBUG_UNLOCK_ALL) {
    G.state = {
      phase: 1,
      unlockedLandmarks: G.WORLD ? G.WORLD.landmarks.map(l => l.id) : [],
      interviewedLandmarks: G.WORLD ? G.WORLD.landmarks.map(l => l.id) : [],
      unlockedGlossary: G.GLOSSARY ? G.GLOSSARY.entries.map(e => e.id) : [],
      acceptedQuests: [],
      completedQuests: G.WORLD ? G.WORLD.quests.map(q => q.id) : [],
      ferryBriefed: true,
      deerPitFound: true,
      shipsSeen: true
    };
    return;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) G.state = { ...defaultState(), ...JSON.parse(raw) };
  } catch (e) {}
}
export function saveState() {
  if (DEBUG_UNLOCK_ALL) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(G.state)); } catch (e) {}
}
