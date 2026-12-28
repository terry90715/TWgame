import { G, ctx, cam, player, dog } from './state.js';
import { gridToScreen, getSpriteDims } from './camera.js';
import { drawExpandedWatercolorTerrain, drawVillageFeaturesAndPaths, drawWaterRipplesAndDust, drawCoastalProps } from './terrain-render.js';
import { drawActiveDottedTrail, drawYSortedEntities, drawInkSparkles, drawSouthwestMistyShips } from './entity-render.js';
import { drawWaterSunGlints, drawHearthSmokeAndSeaBirds } from './atmosphere.js';
import { drawVellumTracingOverlay } from './tracing-overlay.js';
import { getNpcSpriteKey, getActiveQuest } from './ui-dialogue.js';

// ============================================================
// RENDERING
// ============================================================
export function render() {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';

  // 1. Warm Field-Notebook Watercolor Grassland Base (NO dead white border anywhere!)
  ctx.fillStyle = '#EFEAD8';
  ctx.fillRect(0, 0, G.viewW, G.viewH);

  if (!G.WORLD || !G.assetsReady) {
    ctx.fillStyle = '#5E564C';
    ctx.font = '700 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('正在展開 1620 年代倒風內海古地圖繪本…', G.viewW / 2, G.viewH / 2);
    return;
  }

  // 2. Smooth Continuous Watercolor Terrain + Exact Marching Squares Ink Shoreline + Diagonal Wave Hatching
  drawExpandedWatercolorTerrain();
  drawWaterSunGlints();

  // 3. Village Courtyards & Land-Only Hand-Drawn Dotted Footpaths
  drawVillageFeaturesAndPaths();

  // 4. Water Ripples, Footstep Dust, Coastal Props (Piers, Bamboo Weirs, Deer Pit)
  drawWaterRipplesAndDust();
  drawCoastalProps();

  // 5. Dynamic Hand-Drawn Dotted Walking Trail
  drawActiveDottedTrail();

  // 6. Y-Sorted Hand-Drawn Sprites (Unified Height Scale!)
  drawYSortedEntities();
  drawHearthSmokeAndSeaBirds();
  drawInkSparkles();

  // 7. Southwest Misty Ships Silhouette Easter Egg
  drawSouthwestMistyShips();

  // 8. Non-Occluding Foreground Labels (avoids Mada, Dog, NPC faces & right controls!)
  if (G.tracingAlpha < 0.65) {
    drawForegroundLabels(1 - G.tracingAlpha);
  }

  // 9. Warm Frosted Vellum Tracing-Paper Overlay (`今昔透視` — Clean Monochrome Lines ONLY!)
  if (G.tracingAlpha > 0.01) {
    drawVellumTracingOverlay(G.tracingAlpha);
  }

  // 10. Subtle Edge Directional Pointer toward Active Quest Target
  drawQuestDirectionArrow();
  drawPlayerDirectionArrow();

  // Soft paper vignette around edges of sketchbook
  if (!render._vig || render._vigW !== G.viewW || render._vigH !== G.viewH) {
    render._vigW = G.viewW; render._vigH = G.viewH;
    render._vig = ctx.createRadialGradient(G.viewW/2, G.viewH/2, G.viewW*0.36, G.viewW/2, G.viewH/2, G.viewH*0.74);
    render._vig.addColorStop(0, 'rgba(244,239,226,0)');
    render._vig.addColorStop(1, 'rgba(196,184,160,0.22)');
  }
  ctx.fillStyle = render._vig;
  ctx.fillRect(0, 0, G.viewW, G.viewH);
}

// ============================================================
// NON-OCCLUDING, SCREEN-EDGE-CLAMPED FOREGROUND LABELS
// ============================================================
export function drawForegroundLabels(alpha) {
  if (G.raceState !== 'idle') return; // Keep Sialong race track 100% uncluttered during Douzou!
  const z = cam.zoom;
  ctx.save();

  const placedRects = [];
  const inRightControls = (x, y, halfW) => (x + halfW > G.viewW - 60 && y < 244);
  const clampLabelX = (x, y, halfW) => {
    let cx = Math.max(halfW + 10, Math.min(G.viewW - halfW - 10, x));
    if (inRightControls(cx, y, halfW)) cx = Math.min(cx, G.viewW - 64 - halfW);
    return Math.max(halfW + 8, cx);
  };

  const playerScreen = gridToScreen(player.gx, player.gy);
  const dogScreen = gridToScreen(dog.gx, dog.gy);

  // 1. Landmark Nameplates (clamped inside screen edges, avoids Mada, Dog & right HUD!)
  const drawnNames = new Set();
  for (const lm of G.WORLD.landmarks) {
    if (drawnNames.has(lm.name)) continue;
    const p = gridToScreen(lm.gx, lm.gy);
    if (p.x < -30 || p.x > G.viewW + 30 || p.y < 64 || p.y > G.viewH - 64) continue;
    ctx.font = '800 11px -apple-system, "Noto Sans TC", sans-serif';
    const halfW = ctx.measureText(lm.name).width / 2 + 13;
    let ly = Math.max(82, Math.min(G.viewH - 82, p.y + 46 * z));
    let lx = clampLabelX(p.x, ly, halfW);

    let labelAlpha = alpha;
    const nearPlayerBody = Math.abs(lx - playerScreen.x) < halfW + 24 && (ly > playerScreen.y - 62 * z && ly < playerScreen.y + 16 * z);
    const nearDogBody = !player.inWater && Math.abs(lx - dogScreen.x) < halfW + 22 && (ly > dogScreen.y - 36 * z && ly < dogScreen.y + 18 * z);
    if (nearPlayerBody || nearDogBody) {
      ly = Math.max(82, Math.min(playerScreen.y, dogScreen.y) - 68 * z);
      lx = clampLabelX(lx, ly, halfW);
      labelAlpha = alpha * 0.78;
    }

    for (let tries = 0; tries < 5; tries++) {
      const hit = placedRects.find(r => Math.abs(lx - r.x) < halfW + r.hw + 6 && Math.abs(ly - r.y) < 24);
      if (!hit) break;
      ly = hit.y + 25;
    }
    if (ly < 78 || ly > G.viewH - 78) continue;
    if (placedRects.some(r => Math.abs(lx - r.x) < halfW + r.hw + 6 && Math.abs(ly - r.y) < 24)) continue;
    lx = clampLabelX(lx, ly, halfW);
    placedRects.push({ x: lx, y: ly, hw: halfW });
    drawnNames.add(lm.name);

    const unlocked = G.state.unlockedLandmarks.includes(lm.id);
    ctx.globalAlpha = labelAlpha;
    drawPaperTag(lx, ly, lm.name, unlocked ? 'rgba(250,247,240,0.96)' : 'rgba(239,232,216,0.92)', '#1E1B18', unlocked ? '#B84A39' : null);
  }

  // 2. NPC Speech Bubbles & Name Tags (never covers NPC face, black dog, or right buttons!)
  ctx.globalAlpha = alpha;
  for (const npc of G.WORLD.npcs) {
    const p = gridToScreen(npc.gx, npc.gy);
    if (p.x < 14 || p.x > G.viewW - 14 || p.y < 84 || p.y > G.viewH - 80) continue;
    if (drawnNames.has(npc.name)) continue;

    const spKey = getNpcSpriteKey(npc);
    const dims = getSpriteDims(spKey, 1.0);
    const headTopY = p.y - (dims ? dims.h * dims.ay : 50) * z;

    const bubbleSuppressed = npc.bubbleSuppressUntil && G.elapsed < npc.bubbleSuppressUntil;
    if (!bubbleSuppressed && !inRightControls(p.x, headTopY - 22 * z, 18)) {
      const nearPlayer = Math.hypot(player.gx - npc.gx, player.gy - npc.gy) < 3.6;
      const hasUnacceptedQuest = npc.questId && !G.state.acceptedQuests.includes(npc.questId) && !G.state.completedQuests.includes(npc.questId);
      const hasDeliverableQuest = npc.completesQuest && G.state.acceptedQuests.includes(npc.completesQuest) && !G.state.completedQuests.includes(npc.completesQuest);
      const hasQuest = Boolean(hasUnacceptedQuest || hasDeliverableQuest);
      if (nearPlayer || hasQuest) {
        const bob = Math.sin(G.elapsed * 3.1 + npc.gx) * 2.2 * z;
        const by = Math.max(76, headTopY - 26 * z + bob);
        ctx.fillStyle = hasQuest ? '#B84A39' : '#FAF7F0';
        ctx.strokeStyle = '#1E1B18'; ctx.lineWidth = 1.3 * z;
        ctx.beginPath();
        ctx.roundRect(p.x - 13*z, by, 26*z, 15*z, 6*z);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = hasQuest ? '#FAF7F0' : '#1E1B18';
        ctx.beginPath();
        ctx.arc(p.x - 5*z, by + 7.5*z, 1.35*z, 0, Math.PI*2);
        ctx.arc(p.x, by + 7.5*z, 1.35*z, 0, Math.PI*2);
        ctx.arc(p.x + 5*z, by + 7.5*z, 1.35*z, 0, Math.PI*2);
        ctx.fill();
      }
    }

    if (z >= 0.72) {
      ctx.font = `700 ${Math.max(9.5, Math.round(10 * z))}px -apple-system, "Noto Sans TC", sans-serif`;
      const nw = ctx.measureText(npc.name).width;
      const halfW = nw / 2 + 5;
      let ny = p.y + 13 * z;
      let nx = clampLabelX(p.x, ny, halfW);
      // Do not cover the black dog!
      const hitsDog = !player.inWater && Math.abs(nx - dogScreen.x) < halfW + 16 && Math.abs(ny - (dogScreen.y - 12 * z)) < 20;
      const hitsPlayer = Math.abs(nx - playerScreen.x) < halfW + 20 && ny > playerScreen.y - 64 * z && ny < playerScreen.y + 18 * z;
      if (hitsDog || hitsPlayer) ny = Math.min(playerScreen.y, dogScreen.y) - 72 * z;
      for (let tries = 0; tries < 8; tries++) {
        const hit = placedRects.find(r => Math.abs(nx - r.x) < halfW + r.hw + 6 && Math.abs(ny - r.y) < 20);
        if (!hit) break;
        ny = hit.y - 21;
      }
      ny = Math.max(84, Math.min(G.viewH - 84, ny));
      if (placedRects.some(r => Math.abs(nx - r.x) < halfW + r.hw + 4 && Math.abs(ny - r.y) < 18)) continue;
      nx = clampLabelX(nx, ny, halfW);
      if (!inRightControls(nx, ny, halfW)) {
        drawnNames.add(npc.name);
        placedRects.push({ x: nx, y: ny, hw: halfW });
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(250, 247, 240, 0.9)';
        ctx.beginPath(); ctx.roundRect(nx - halfW, ny - 7, halfW * 2, 14, 4); ctx.fill();
        ctx.fillStyle = '#1E1B18';
        ctx.fillText(npc.name, nx, ny + 3.5);
      }
    }
  }
  ctx.restore();
}

export function drawPaperTag(x, y, text, bg, fg, dotColor) {
  ctx.save();
  ctx.font = '800 11px -apple-system, "Noto Sans TC", sans-serif';
  const tw = ctx.measureText(text).width;
  const bw = tw + (dotColor ? 24 : 16);
  const bh = 20;
  ctx.fillStyle = bg; ctx.strokeStyle = fg; ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.roundRect(x - bw/2, y - bh/2, bw, bh, 99); ctx.fill(); ctx.stroke();
  if (dotColor) {
    const dx = x - bw/2 + 9.5;
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.moveTo(dx, y - 3.5); ctx.lineTo(dx + 3.5, y); ctx.lineTo(dx, y + 3.5); ctx.lineTo(dx - 3.5, y);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + (dotColor ? 4 : 0), y + 0.5);
  ctx.restore();
}

// Edge Directional Pointer Arrow toward Off-Screen Active Quest Target
export function drawPlayerDirectionArrow() {
  if (G.raceState !== 'idle') return;
  const tp = gridToScreen(player.gx, player.gy);
  const marginX = 30, topPad = 118, botPad = 92;
  if (tp.x >= marginX && tp.x <= G.viewW - marginX && tp.y >= topPad && tp.y <= G.viewH - botPad) return;
  const cx = G.viewW / 2, cy = G.viewH / 2;
  const ang = Math.atan2(tp.y - cy, tp.x - cx);
  const maxRx = G.viewW / 2 - 26, maxRy = G.viewH / 2 - 108;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const scale = Math.min(Math.abs(cos) > 0.01 ? maxRx / Math.abs(cos) : 9999, Math.abs(sin) > 0.01 ? maxRy / Math.abs(sin) : 9999);
  const ax = Math.max(38, Math.min(G.viewW - 38, cx + cos * scale));
  const ay = Math.max(134, Math.min(G.viewH - 108, cy + sin * scale));
  ctx.save();
  ctx.translate(ax, ay);
  // hand-drawn paper tag with ink arrow + 麻達
  ctx.fillStyle = 'rgba(252,249,241,0.96)';
  ctx.strokeStyle = '#1E1B18'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(-26, -13, 52, 26, 13); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(-14, 0); ctx.rotate(ang);
  ctx.fillStyle = '#B84A39'; ctx.strokeStyle = '#FAF7F0'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-2.5, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#1E1B18'; ctx.font = '800 11px -apple-system, "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('麻達', 9, 0.5);
  ctx.restore();
}
export function drawQuestDirectionArrow() {
  const q = getActiveQuest();
  if (!q || G.tracingAlpha > 0.5 || G.raceState !== 'idle') return;
  const tp = gridToScreen(q.targetGx, q.targetGy);
  const marginX = 28, topPad = 112, botPad = 88;
  if (tp.x >= marginX && tp.x <= G.viewW - marginX && tp.y >= topPad && tp.y <= G.viewH - botPad) return;

  const cx = G.viewW / 2, cy = G.viewH / 2;
  const ang = Math.atan2(tp.y - cy, tp.x - cx);
  const maxRx = G.viewW / 2 - 24;
  const maxRy = G.viewH / 2 - 102;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const scale = Math.min(
    Math.abs(cos) > 0.01 ? maxRx / Math.abs(cos) : 9999,
    Math.abs(sin) > 0.01 ? maxRy / Math.abs(sin) : 9999
  );
  const ax = Math.max(22, Math.min(G.viewW - 22, cx + cos * scale));
  const ay = Math.max(126, Math.min(G.viewH - 100, cy + sin * scale));

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = '#B84A39';
  ctx.strokeStyle = '#FAF7F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
