import { G, canvas, ctx, cam, player, dog, introCue, sprites, defaultState, loadState, saveState } from './state.js';
import { BAKALOAN_YOUTH_IMG } from './postcard-assets.js';
import { gridToScreen, screenToGrid, clampCameraTarget, centerCameraOn } from './camera.js';
import { buildVellumTexture, buildWorldMap } from './world-map.js';
import { getNpcStandPoint, setPlayerDestination } from './collisions.js';
import { locState, update, spawnInkSparkles } from './simulation.js';
import { render } from './hud-canvas.js';
import { initDialogueBindings, showToast, openGlossaryNote, closeGlossaryNote, openNpcDialogue, closeDialogue, openStoryModal, updateQuestPill, updateCountersUI } from './ui-dialogue.js';
import { openChronicleModal, renderChronicleModal } from './ui-chronicle.js';
import { initDouzouBindings } from './douzou.js';
import { unlockAudioOnFirstGesture, attachBgmFromManifest, isAudioMuted, setAudioMuted, emitAudioEvent } from './audio-hooks.js';

// Prevent iOS Safari / Chrome gesture & double-tap zoom permanently
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => {
  document.addEventListener(ev, e => e.preventDefault(), { passive: false });
});
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
  const now = Date.now();
  if (now - lastTouchEnd <= 280 && !e.target.closest('.modal-body')) {
    e.preventDefault();
  }
  lastTouchEnd = now;
}, { passive: false });

// ============================================================
// INPUT: Single-Handed Tap + Clamped Smooth Drag (14px threshold!) + Pinch Zoom
// ============================================================
const activePointers = new Map();
let isDragging = false;
let isPinching = false;
let dragStartX = 0, dragStartY = 0;
let camStartX = 0, camStartY = 0;
let pinchStartDist = 0, pinchStartZoom = 1;

function getCanvasCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

canvas.addEventListener('pointerdown', e => {
  unlockAudioOnFirstGesture();
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);

  if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = cam.targetZoom;
    isPinching = true;
    isDragging = true;
  } else if (activePointers.size === 1) {
    isDragging = false;
    isPinching = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    camStartX = cam.targetX;
    camStartY = cam.targetY;
  }
});

canvas.addEventListener('pointermove', e => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (isPinching && activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 10) {
      cam.targetZoom = Math.max(0.55, Math.min(1.65, pinchStartZoom * (dist / pinchStartDist)));
    }
    return;
  }
  if (activePointers.size === 1 && G.raceState === 'idle') {
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!isDragging && Math.hypot(dx, dy) > 14) {
      isDragging = true;
      cam.manualPan = true;
    }
    if (isDragging) {
      const c = clampCameraTarget(camStartX + dx / cam.zoom, camStartY + dy / cam.zoom);
      cam.targetX = c.x;
      cam.targetY = c.y;
      cam.x = c.x;
      cam.y = c.y;
      cam.vx = 0; cam.vy = 0;
    }
  }
});

function handlePointerEnd(e) {
  const movedDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
  const wasDragging = isDragging || isPinching || movedDist > 14;
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) isPinching = false;
  if (activePointers.size > 0 || wasDragging || !G.WORLD || G.raceState !== 'idle') return;

  const pt = getCanvasCoords(e.clientX, e.clientY);

  // 0. Q10: When Tracing Paper is ON, allow clicking glowing modern landmark cards ONLY — lock empty-ground walking!
  if (G.tracingMode && G.tracingAlpha > 0.35) {
    for (let i = G.tracingHitTargets.length - 1; i >= 0; i--) {
      const h = G.tracingHitTargets[i];
      if (pt.x >= h.x - 4 && pt.x <= h.x + h.w + 4 && pt.y >= h.y - 4 && pt.y <= h.y + h.h + 4) {
        emitAudioEvent('sfx_ui_tap', { target: 'tracing_landmark', lmId: h.landmarkId });
        openChronicleModal('postcards', h.landmarkId);
        return;
      }
    }
    showToast('硫酸紙模式僅供拖曳看圖與點地標明信片；收起即可繼續漫遊', null, 'normal');
    return;
  }

  const g = screenToGrid(pt.x, pt.y);

  // 1. Southwest Misty Ships Easter Egg
  const ships = G.WORLD.easterEggs.mistyShips;
  const sx = G.state.phase >= 2 ? ships.phase2Gx : ships.gx;
  const sy = G.state.phase >= 2 ? ships.phase2Gy : ships.gy;
  if (Math.hypot(g.gx - sx, g.gy - sy) < 2.6) {
    G.state.shipsSeen = true;
    saveState();
    showToast(G.state.phase >= 2 ? ships.narrationPhase2 : ships.narrationPhase1, null, 'high');
    return;
  }

  // 2. East Meadow 覆草獵鹿窟 Easter Egg
  const pit = G.WORLD.easterEggs.deerPit;
  if (Math.hypot(g.gx - pit.gx, g.gy - pit.gy) < 1.6) {
    G.pendingNpcDialogue = null;
    setPlayerDestination(pit.gx - 1.1, pit.gy + 0.9);
    cam.manualPan = false;
    G.state.deerPitFound = true;
    if (!G.state.unlockedGlossary.includes(pit.glossaryId)) {
      G.state.unlockedGlossary.push(pit.glossaryId);
    }
    saveState();
    updateCountersUI();
    openStoryModal('麻豆社東側草地・田野彩蛋', pit.title, pit.text, {
      label: '查看「覆草鹿窟」辭典卡',
      onClick: () => openGlossaryNote(pit.glossaryId, false)
    });
    return;
  }

  // 3. Q4: Click on any NPC -> if nearby (<2.2) open immediately; if distant, walk to stand point FIRST and open upon arrival!
  for (const npc of G.WORLD.npcs) {
    const np = gridToScreen(npc.gx, npc.gy);
    const z = cam.zoom;
    if (Math.abs(pt.x - np.x) < 28 * z && pt.y >= np.y - 82 * z && pt.y <= np.y + 10 * z) {
      const stand = getNpcStandPoint(npc);
      const distToNpc = Math.hypot(player.gx - npc.gx, player.gy - npc.gy);
      closeDialogue();
      document.getElementById('gloss-note').classList.remove('show');
      cam.manualPan = false;
      if (distToNpc < 2.2) {
        G.pendingNpcDialogue = null;
        player.path = [];
        const sdx = (npc.gx - player.gx) - (npc.gy - player.gy);
        if (Math.abs(sdx) > 0.05) player.dir = sdx >= 0 ? 1 : -1;
        openNpcDialogue(npc);
      } else {
        G.pendingNpcDialogue = npc;
        setPlayerDestination(stand.gx, stand.gy);
      }
      return;
    }
  }

  // 4. Q14: Tap directly on Mada OR Black Dog -> happy hop + pet-dog animation!
  const mp = gridToScreen(player.gx, player.gy);
  const dp = gridToScreen(dog.gx, dog.gy);
  const hitMada = !player.inWater && Math.hypot(pt.x - mp.x, pt.y - (mp.y - 24 * cam.zoom)) < 26 * cam.zoom;
  const hitDog = !player.inWater && Math.hypot(pt.x - dp.x, pt.y - (dp.y - 12 * cam.zoom)) < 22 * cam.zoom;
  if (hitMada || hitDog) {
    G.pendingNpcDialogue = null;
    player.path = [];
    player.idleTimer = 5;
    player.idlePose = 'pet_dog';
    player.idlePoseTimer = 3.5;
    dog.emotion = 'happy';
    dog.emotionTimer = 2.8;
    spawnInkSparkles(dog.gx, dog.gy);
    emitAudioEvent('vo_dog_bark', { reason: 'tap_happy' });
    showToast(hitDog ? '台灣黑土狗開心地搖著尾巴跳了起來！' : '麻達蹲下來摸了摸忠心的台灣黑土狗！', null, 'normal');
    return;
  }

  // 5. Free-roam tap: Mada walks immediately; camera recaptures once Mada exits center ±25% W / ±22% H (Decision A3)
  G.pendingNpcDialogue = null;
  closeDialogue();
  document.getElementById('gloss-note').classList.remove('show');
  emitAudioEvent('sfx_ui_tap', { target: 'map_walk' });
  setPlayerDestination(g.gx, g.gy);
}
canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', e => { activePointers.delete(e.pointerId); isPinching = false; isDragging = false; });

// UI Button Bindings (Q17 Strict Single-Layer UI!)
document.getElementById('btn-tracing').addEventListener('click', () => {
  unlockAudioOnFirstGesture();
  closeDialogue();
  document.getElementById('gloss-note').classList.remove('show');
  G.tracingMode = !G.tracingMode;
  document.getElementById('btn-tracing').classList.toggle('active', G.tracingMode);
  updateCountersUI();
  emitAudioEvent('sfx_page_flip', { target: 'tracing', on: G.tracingMode });
  showToast(G.tracingMode ? '已開硫酸紙：點微光地標直接看明信片' : '收起描圖紙，回到 1620s 倒風內海');
});
document.getElementById('btn-chronicle').addEventListener('click', () => {
  unlockAudioOnFirstGesture();
  openChronicleModal('postcards');
});
document.getElementById('btn-close-chronicle').addEventListener('click', () => {
  document.getElementById('chronicle-modal').classList.remove('show');
});
document.getElementById('btn-reset-progress').addEventListener('click', () => {
  const lmCount = G.state.unlockedLandmarks.length;
  const lmTotal = G.WORLD ? G.WORLD.landmarks.length : 6;
  const glCount = G.state.unlockedGlossary.length;
  const glTotal = G.GLOSSARY ? G.GLOSSARY.entries.length : 16;
  document.getElementById('confirm-reset-desc').textContent =
    `將清除目前已收集的地標明信片（${lmCount}/${lmTotal}）、田野辭典（${glCount}/${glTotal}）與主線託付進度，並回到 1620s 麻豆社開場位置。此操作無法復原。`;
  document.getElementById('confirm-reset-modal').classList.add('show');
  setTimeout(() => document.getElementById('btn-reset-cancel').focus(), 20);
});
document.getElementById('btn-reset-cancel').addEventListener('click', () => {
  document.getElementById('confirm-reset-modal').classList.remove('show');
});
// Q18: Confirmed Reset restores full ?fresh=1 opening 30s state!
document.getElementById('btn-reset-confirm').addEventListener('click', () => {
  document.getElementById('confirm-reset-modal').classList.remove('show');
  document.getElementById('chronicle-modal').classList.remove('show');
  closeDialogue();
  document.getElementById('gloss-note').classList.remove('show');
  G.tracingMode = false;
  document.getElementById('btn-tracing').classList.remove('active');
  G.pendingNpcDialogue = null;
  G.state = defaultState();
  player.hasMoved = false;
  player.path = [];
  player.inWater = false;
  player.gx = G.WORLD.startTile.gx;
  player.gy = G.WORLD.startTile.gy;
  dog.gx = player.gx - 1.25;
  dog.gy = player.gy + 0.85;
  dog.vx = 0; dog.vy = 0;
  dog.emotion = 'normal'; dog.emotionTimer = 0;
  introCue.active = true;
  introCue.phase = 'trot_out';
  introCue.timer = 0;
  introCue.deerRewardShown = false;
  introCue.wanliBankHintShown = false;
  introCue.wanliWaterAlertShown = false;
  introCue.pendingDeliveryToast = false;
  locState.id = null; locState.candidateId = null; locState.candidateTime = 0; locState.text = '';
  cam.manualPan = false;
  cam.zoom = 0.84;
  cam.targetZoom = 0.84;
  centerCameraOn(44.6, 39.4, true);
  saveState();
  updateCountersUI();
  updateQuestPill();
  renderChronicleModal();
  showToast('已重置探索進度，回到 1620s 麻豆社開場（0/6）', null, 'high');
});
document.getElementById('tab-postcards').addEventListener('click', () => { G.activeTab = 'postcards'; G.selectedPostcardId = null; renderChronicleModal(); });
document.getElementById('tab-glossary').addEventListener('click', () => { G.activeTab = 'glossary'; renderChronicleModal(); });
document.getElementById('btn-close-gloss').addEventListener('click', closeGlossaryNote);

document.getElementById('btn-compass').addEventListener('click', () => {
  cam.manualPan = false;
  cam.targetZoom = 0.96;
  centerCameraOn(player.gx, player.gy, false);
  showToast('正北朝上・已回到麻達與黑土狗身邊');
});
document.getElementById('btn-zoom-in').addEventListener('click', () => {
  cam.targetZoom = Math.min(1.6, cam.targetZoom + 0.18);
});
document.getElementById('btn-zoom-out').addEventListener('click', () => {
  cam.targetZoom = Math.max(0.55, cam.targetZoom - 0.18);
});
const soundBtn = document.getElementById('btn-sound');
function syncSoundButtonUI() {
  if (!soundBtn) return;
  const muted = isAudioMuted();
  soundBtn.classList.toggle('muted', muted);
  soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
}
syncSoundButtonUI();
if (soundBtn) {
  soundBtn.addEventListener('click', () => {
    const nextMuted = !isAudioMuted();
    setAudioMuted(nextMuted);
    if (!nextMuted) {
      unlockAudioOnFirstGesture();
      emitAudioEvent('sfx_gloss_unlock', { target: 'sound_on' });
    }
    syncSoundButtonUI();
    showToast(nextMuted ? '已靜音（隨時可點右上角重開）' : '已開啟 1620s 竹林海風與互動音效');
  });
}

document.getElementById('dialogue-box').addEventListener('click', e => {
  const btn = e.target.closest('.gloss-link');
  if (btn) openGlossaryNote(btn.dataset.glossId, true);
});
document.getElementById('story-modal').addEventListener('click', e => {
  const btn = e.target.closest('.gloss-link');
  if (btn) {
    document.getElementById('story-modal').classList.remove('show');
    openGlossaryNote(btn.dataset.glossId, false);
  }
});

function resize() {
  const app = document.getElementById('app');
  G.viewW = app.clientWidth;
  G.viewH = app.clientHeight;
  G.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(G.viewW * G.dpr);
  canvas.height = Math.round(G.viewH * G.dpr);
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
}
window.addEventListener('resize', resize);

// Source sprites carry a faint semi-transparent paper halo (alpha~114 wash
// filling the whole rectangle) — on the map it reads as a pale rectangle
// around every bamboo/palm/character. Strip it once at load: near-transparent
// pixels become fully transparent, solid pixels fully opaque.
function cleanSpriteAlpha(img) {
  try {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return img;
    const off = document.createElement('canvas'); off.width = w; off.height = h;
    const octx = off.getContext('2d', { willReadFrequently: true });
    octx.drawImage(img, 0, 0);
    const data = octx.getImageData(0, 0, w, h);
    const px = data.data;
    for (let i = 3; i < px.length; i += 4) {
      const a = px[i];
      px[i] = a < 150 ? 0 : (a > 205 ? 255 : Math.round((a - 150) / 55 * 255));
    }
    octx.putImageData(data, 0, 0);
    off.naturalWidth = w; off.naturalHeight = h;
    return off;
  } catch (e) { return img; }
}

async function boot() {
  resize();
  buildVellumTexture();

  const [mRes, wRes, gRes] = await Promise.all([
    fetch('assets/manifest.json'),
    fetch('data/world.json'),
    fetch('data/glossary.json')
  ]);
  G.MANIFEST = await mRes.json();
  attachBgmFromManifest(G.MANIFEST);
  G.MANIFEST.sprites['npc_bakaloan_ally'] = { src: BAKALOAN_YOUTH_IMG, anchorX: 0.5, anchorY: 0.985, displayH: 58, displayW: 32 };
  G.WORLD = await wRes.json();
  G.GLOSSARY = await gRes.json();
  G.GRID = G.WORLD.gridSize || 84;
  loadState();

  const entries = Object.entries(G.MANIFEST.sprites);
  const loadText = document.querySelector('.load-text');
  let loadedCount = 0;
  const spriteLoads = entries.map(([key, info]) => new Promise(resolve => {
    const img = new Image();
    const done = () => {
      loadedCount++;
      if (loadText) loadText.textContent = '正在展開 1620 年代倒風內海古地圖繪本… ' + Math.round(loadedCount / entries.length * 100) + '%';
      resolve();
    };
    img.onload = () => { sprites[key] = cleanSpriteAlpha(img); done(); };
    img.onerror = () => { console.error('Failed sprite:', info.src); done(); };
    img.src = info.src;
  }));
  // Never let a slow/failed sprite hold the game hostage (iPhone in-app
  // browser sat on the loading veil): enter after 4s, sprites pop in as
  // they arrive.
  await Promise.race([
    Promise.all(spriteLoads),
    new Promise(r => setTimeout(r, 4000))
  ]);

  buildWorldMap();
  player.gx = G.WORLD.startTile.gx;
  player.gy = G.WORLD.startTile.gy;
  dog.gx = player.gx - 1.25;
  dog.gy = player.gy + 0.85;

  // Fresh opening 30s visual cue: frame Mada, Black Dog, waving Elder & Wanli Creek shoreline simultaneously!
  const isFreshIntro = G.state.acceptedQuests.length === 0 && G.state.completedQuests.length === 0;
  introCue.active = isFreshIntro;
  cam.zoom = isFreshIntro ? 0.84 : 0.94;
  cam.targetZoom = cam.zoom;
  centerCameraOn(isFreshIntro ? 44.6 : player.gx, isFreshIntro ? 39.4 : player.gy, true);

  G.assetsReady = true;
  updateCountersUI();
  updateQuestPill();
  render(); // Synchronously paint full 1620s map BEFORE lifting loading veil — zero blank flash!
  const veil = document.getElementById('loading-veil');
  if (veil) veil.classList.add('hidden');

  function frame(now) {
    const dt = Math.min(1 / 30, Math.max(0, (now - G.lastTime) / 1000));
    G.lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

initDialogueBindings();
initDouzouBindings();
boot();
// Failsafe: whatever happens above, never sit on the loading veil >8s.
setTimeout(() => {
  const veil = document.getElementById('loading-veil');
  if (veil && !veil.classList.contains('hidden')) veil.classList.add('hidden');
}, 8000);
