// ============================================================
// RESERVED AUDIO / VOICE EVENT HOOKS (Silent No-Op Until Assets Land)
// Conforms to soul/audio-and-cost.md & specs/mainline-vertical-slice-spec.md §四.2
// ============================================================
const AUDIO_STATE = {
  unlocked: false,
  muted: false,
  recentEvents: [],
  hooks: [
    'amb_village', 'amb_creek',
    'sfx_ui_tap', 'sfx_page_flip', 'sfx_mada_step', 'sfx_raft_splash',
    'vo_npc_greet', 'vo_dog_bark',
  ],
};

export function unlockAudioOnFirstGesture() {
  if (!AUDIO_STATE.unlocked) AUDIO_STATE.unlocked = true;
}

export function setAudioMuted(muted) {
  AUDIO_STATE.muted = Boolean(muted);
}

export function emitAudioEvent(hookId, meta = null) {
  if (AUDIO_STATE.muted) return;
  AUDIO_STATE.recentEvents.push({ hookId, meta, t: performance.now() });
  if (AUDIO_STATE.recentEvents.length > 24) AUDIO_STATE.recentEvents.shift();
}

window.__MADOU_AUDIO_HOOKS__ = AUDIO_STATE;
