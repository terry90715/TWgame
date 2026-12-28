import { G, ctx, cam } from './state.js';
import { POSTCARD_IMG_ELS } from './postcard-assets.js';
import { gridToScreen } from './camera.js';

// ============================================================
// WARM FROSTED HANDWRITTEN VELLUM TRACING-PAPER OVERLAY (`今昔透視`)
// Clickable Glowing Landmark Nodes -> Direct Postcard Loop!
// ============================================================
export const HAND_FONT = '"Kaiti TC", "STKaiti", "BiauKai", "DFKai-SB", "Noto Serif TC", Georgia, serif';

export function drawVellumTracingOverlay(alpha) {
  const z = cam.zoom;
  G.tracingHitTargets = [];
  ctx.save();
  ctx.globalAlpha = alpha;

  // 1. Warm Frosted Translucent Rice-White Tracing Vellum (balanced opacity so 1620s map stays legible!)
  ctx.fillStyle = 'rgba(249, 245, 234, 0.56)';
  ctx.fillRect(0, 0, G.viewW, G.viewH);
  if (G.vellumPattern) {
    ctx.fillStyle = G.vellumPattern;
    ctx.fillRect(0, 0, G.viewW, G.viewH);
  }

  // 2. Clean Monochrome Slate-Ink Modern Tainan District Outlines (dashed hand-drawn contours)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of G.WORLD.modernDistricts) {
    const pts = d.curvePoly.map(([gx, gy]) => gridToScreen(gx, gy));
    ctx.save();
    ctx.strokeStyle = 'rgba(44, 63, 82, 0.52)';
    ctx.fillStyle = 'rgba(44, 63, 82, 0.025)';
    ctx.lineWidth = 1.3 * z;
    ctx.setLineDash([7 * z, 5 * z]);
    ctx.beginPath();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % n];
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
      if (i === 0) ctx.moveTo((pts[n-1].x + p0.x)/2, (pts[n-1].y + p0.y)/2);
      ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Modern Indicator Cartographic Lines (National Hwy 1, Expy 84, and 1620s Eastern Lagoon Shore!)
  const hwy1 = [[32, 10], [40, 22], [47.2, 34.5], [55.5, 47], [65, 59], [74, 70]];
  ctx.save();
  ctx.strokeStyle = 'rgba(44, 63, 82, 0.72)';
  ctx.lineWidth = 2.4 * z;
  ctx.beginPath();
  hwy1.forEach(([gx, gy], i) => {
    const p = gridToScreen(gx, gy);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.strokeStyle = 'rgba(249, 245, 234, 0.92)';
  ctx.lineWidth = 0.95 * z;
  ctx.stroke();
  ctx.restore();

  const expy84 = [[12, 42], [23, 36.5], [34, 31.5], [44.5, 27.5], [56, 22.5]];
  ctx.save();
  ctx.strokeStyle = 'rgba(44, 63, 82, 0.60)';
  ctx.lineWidth = 1.6 * z;
  ctx.setLineDash([8 * z, 4 * z]);
  ctx.beginPath();
  expy84.forEach(([gx, gy], i) => {
    const p = gridToScreen(gx, gy);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.restore();

  // 1620s Eastern Lagoon Shoreline contour extending from Maogangwei past Madou Harbor, Xuejia & Jiali!
  const ancientEastCoast = [
    [24.0, 14.0], [27.5, 22.0], [29.6, 29.0], [30.2, 36.0],
    [28.0, 43.5], [26.2, 51.0], [27.5, 58.5]
  ];
  ctx.save();
  ctx.strokeStyle = 'rgba(138, 58, 42, 0.72)';
  ctx.lineWidth = 1.75 * z;
  ctx.setLineDash([8 * z, 4 * z, 2 * z, 4 * z]);
  ctx.beginPath();
  ancientEastCoast.forEach(([gx, gy], i) => {
    const p = gridToScreen(gx, gy);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.restore();

  // 3b. Refined Monochrome Architect Elevation Silhouettes at Modern Landmark Coordinates (3-tier stroke weights, zero NPC face overlap!)
  const drawArchSketch = (gx, gy, kind) => {
    const p = gridToScreen(gx, gy);
    if (p.x < -40 || p.x > G.viewW + 40 || p.y < 86 || p.y > G.viewH - 84) return;
    const sc = Math.max(0.62, Math.min(1.1, z));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sc, sc);
    ctx.strokeStyle = 'rgba(44, 63, 82, 0.68)';
    ctx.fillStyle = 'rgba(44, 63, 82, 0.06)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'zongye') {
      // 總爺紅樓：二層圓拱立面速寫
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-22, -6); ctx.lineTo(0, -17); ctx.lineTo(22, -6); ctx.lineTo(20, 10); ctx.lineTo(-20, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(20, -6); ctx.moveTo(-20, 2); ctx.lineTo(20, 2); ctx.stroke();
      ctx.lineWidth = 0.75;
      for (const ax of [-13, -4.5, 4.5, 13]) {
        ctx.beginPath(); ctx.arc(ax, 6, 3.2, Math.PI, 0); ctx.stroke();
        ctx.beginPath(); ctx.arc(ax, -1.5, 2.8, Math.PI, 0); ctx.stroke();
      }
    } else if (kind === 'museum') {
      // 倒風內海故事館：斜牆波紋立面
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-18, -11); ctx.lineTo(20, -15); ctx.lineTo(16, 10); ctx.lineTo(-22, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-4, -8, 17, -6);
      ctx.moveTo(-20, 2); ctx.quadraticCurveTo(-4, -2, 16, 0);
      ctx.stroke();
    } else if (kind === 'jiali') {
      // 金唐殿燕尾屋脊＋蕭壠糖廠鋸齒倉庫
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-24, -3); ctx.quadraticCurveTo(-14, -14, -4, -3); ctx.lineTo(-6, 10); ctx.lineTo(-22, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, -9); ctx.lineTo(14, 0); ctx.lineTo(21, -9); ctx.lineTo(26, 0); ctx.lineTo(26, 10); ctx.lineTo(0, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (kind === 'bridge') {
      // 將軍溪跨溪拱橋速寫
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-24, 4); ctx.lineTo(24, 0); ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-20, 3); ctx.quadraticCurveTo(-8, -10, 4, 2); ctx.quadraticCurveTo(14, -9, 22, 0); ctx.stroke();
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(-18, 3); ctx.lineTo(-18, 10); ctx.moveTo(4, 2); ctx.lineTo(4, 10); ctx.moveTo(20, 0); ctx.lineTo(20, 9); ctx.stroke();
    } else if (kind === 'stsp') {
      // 南科潔淨廠房＋善化啤酒廠雙釀酒槽
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(-26, -7, 28, 17); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(-23, -2); ctx.lineTo(-1, -2); ctx.moveTo(-23, 3); ctx.lineTo(-1, 3); ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.rect(7, -10, 9, 20); ctx.rect(18, -7, 9, 17); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(11.5, -10, 4.5, 2, 0, 0, Math.PI * 2); ctx.ellipse(22.5, -7, 4.5, 2, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  };
  drawArchSketch(45.6, 31.8, 'zongye');
  drawArchSketch(32.2, 25.4, 'museum');
  drawArchSketch(35.8, 52.0, 'jiali');
  drawArchSketch(54.4, 49.4, 'bridge');
  drawArchSketch(70.2, 53.8, 'stsp');

  // Shared strict clamping helper so ZERO tracing labels or shields ever hit right +/− buttons or screen edge!
  const placed = [];
  const clampTracingPos = (x, y, halfW, halfH) => {
    let lx = Math.max(halfW + 10, Math.min(G.viewW - halfW - 10, x));
    let ly = Math.max(106 + halfH, Math.min(G.viewH - 80 - halfH, y));
    // Strictly avoid top-right compass / + / − button column!
    if (lx + halfW > G.viewW - 60 && ly - halfH < 246) {
      lx = Math.max(halfW + 10, G.viewW - 64 - halfW);
    }
    for (const r of placed) {
      if (Math.abs(lx - r.x) < halfW + r.hw + 10 && Math.abs(ly - r.y) < halfH + r.hh + 8) {
        ly = r.y + r.hh + halfH + 10;
        if (lx + halfW > G.viewW - 60 && ly - halfH < 246) {
          lx = Math.max(halfW + 10, G.viewW - 64 - halfW);
        }
      }
    }
    return { x: lx, y: ly };
  };

  // Route & Shoreline Shields (strictly clamped, generous spacing from 今・麻豆區!)
  const drawShield = (gx, gy, label, bgColor = '#2C3F52') => {
    const p = gridToScreen(gx, gy);
    if (p.x < -30 || p.x > G.viewW + 30 || p.y < 60 || p.y > G.viewH - 60) return;
    ctx.save();
    ctx.font = `700 10.5px ${HAND_FONT}`;
    const tw = ctx.measureText(label).width;
    const bw = tw + 14, bh = 18;
    const pos = clampTracingPos(p.x, p.y, bw / 2, bh / 2);
    if (pos.y > G.viewH - 80) { ctx.restore(); return; }
    placed.push({ x: pos.x, y: pos.y, hw: bw / 2, hh: bh / 2 });

    ctx.fillStyle = bgColor;
    ctx.beginPath(); ctx.roundRect(pos.x - bw/2, pos.y - bh/2, bw, bh, 5); ctx.fill();
    ctx.fillStyle = '#FAF7F0';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, pos.x, pos.y + 0.5);
    ctx.restore();
  };
  drawShield(49.0, 38.6, '國1・麻豆交流道');
  drawShield(27.2, 35.6, '台84線');
  drawShield(29.8, 37.2, '1620s 倒風內海東岸（昔日岸線）', '#7B3F33');

  // 4. Face-Avoiding, Clickable Glowing Modern District & POI Nodes ("Map as Menu"!)
  const npcAvoid = G.WORLD.npcs.map(npc => {
    const p = gridToScreen(npc.gx, npc.gy);
    return { x: p.x, y: p.y - 26 * z, rx: 46, ry: 34 };
  });

  const glowPulse = 0.5 + 0.5 * Math.sin(G.elapsed * 2.8);

  const placeSafeLabel = (gx, gy, title, sub, isPoi = false, landmarkId = null) => {
    const p = gridToScreen(gx, gy);
    if (p.x < -40 || p.x > G.viewW + 40 || p.y < 64 || p.y > G.viewH - 64) return;
    let lx = p.x, ly = p.y;

    for (const av of npcAvoid) {
      if (Math.abs(lx - av.x) < av.rx + 42 && Math.abs(ly - av.y) < av.ry + 18) {
        ly = av.y + av.ry + 24;
      }
    }
    const estHW = isPoi ? 64 : 78;
    const estHH = sub ? 19 : 12;
    const pos = clampTracingPos(lx, ly, estHW, estHH);
    if (pos.y < 100 || pos.y > G.viewH - 80) return;

    placed.push({ x: pos.x, y: pos.y, hw: estHW, hh: estHH });
    const rect = isPoi
      ? drawTracingPoiPin(pos.x, pos.y, title, glowPulse, Boolean(landmarkId))
      : drawTracingDistrictBadge(pos.x, pos.y, title, sub, glowPulse, Boolean(landmarkId));

    if (landmarkId && rect) {
      G.tracingHitTargets.push({ ...rect, landmarkId, label: title });
    }
  };

  for (const d of G.WORLD.modernDistricts) {
    placeSafeLabel(d.labelGx, d.labelGy, d.label, d.sub, false, d.landmarkId);
  }
  for (const poi of (G.WORLD.modernPois || [])) {
    if (poi.label.includes('南科園區')) continue; // merged into 今・善化／南科 district badge
    placeSafeLabel(poi.gx, poi.gy, poi.label, null, true, poi.landmarkId);
  }
  // Modern landmark thumbnails sitting ON the map at their real positions (map-as-menu)
  for (const lm of G.WORLD.landmarks) {
    const img = POSTCARD_IMG_ELS[lm.id];
    if (!img || !img.complete || !img.naturalWidth) continue;
    const p = gridToScreen(lm.gx, lm.gy);
    if (p.x < -50 || p.x > G.viewW + 50 || p.y < 70 || p.y > G.viewH - 70) continue;
    const w = 86 * Math.max(0.72, Math.min(1.08, z)), h = w * 0.72;
    ctx.save();
    ctx.fillStyle = 'rgba(44,63,82,0.18)';
    ctx.beginPath(); ctx.roundRect(p.x - w/2 - 1, p.y - h - 13, w + 6, h + 6, 6); ctx.fill();
    ctx.fillStyle = '#FCF9F2';
    ctx.beginPath(); ctx.roundRect(p.x - w/2 - 3, p.y - h - 16, w + 6, h + 6, 6); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(p.x - w/2, p.y - h - 13, w, h, 4); ctx.clip();
    ctx.drawImage(img, p.x - w/2, p.y - h - 13, w, h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(184,74,57,0.8)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.roundRect(p.x - w/2 - 3, p.y - h - 16, w + 6, h + 6, 6); ctx.stroke();
    ctx.fillStyle = '#B84A39';
    ctx.beginPath(); ctx.arc(p.x, p.y - 6, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    G.tracingHitTargets.push({ x: p.x - w/2 - 3, y: p.y - h - 16, w: w + 6, h: h + 12, landmarkId: lm.id, label: lm.modernName });
  }

  // Wrapped 2-line cartographic note inside western lagoon (strictly clamped, ZERO left/right cutoff!)
  const lagNote = gridToScreen(21.0, 32.0);
  if (lagNote.x > 20 && lagNote.x < G.viewW - 20 && lagNote.y > 108 && lagNote.y < G.viewH - 96) {
    const nx = Math.max(92, Math.min(G.viewW - 92, lagNote.x));
    ctx.save();
    ctx.font = `italic 700 11px ${HAND_FONT}`;
    ctx.fillStyle = 'rgba(44, 63, 82, 0.84)';
    ctx.textAlign = 'center';
    ctx.fillText('昔日倒風內海', nx, lagNote.y - 6);
    ctx.fillText('今已陸化為學甲・麻豆內陸', nx, lagNote.y + 9);
    ctx.restore();
  }

  ctx.restore();
}

export function drawTracingDistrictBadge(x, y, title, sub, glowPulse = 0.5, clickable = false) {
  ctx.save();
  const displayTitle = title;
  ctx.font = `700 13px ${HAND_FONT}`;
  const t1 = ctx.measureText(displayTitle).width;
  ctx.font = `600 10.5px ${HAND_FONT}`;
  const t2 = sub ? ctx.measureText(sub).width : 0;
  const bw = Math.max(t1 + 20, t2 + 18) + 8;
  const bh = sub ? 37 : 24;

  // Soft warm clickable glow halo on modern landmark cards
  if (clickable) {
    ctx.save();
    ctx.fillStyle = `rgba(184, 74, 57, ${0.10 + glowPulse * 0.10})`;
    ctx.beginPath(); ctx.roundRect(x - bw/2 - 5, y - bh/2 - 5, bw + 10, bh + 10, 11); ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(252, 249, 241, 0.96)';
  ctx.strokeStyle = clickable ? `rgba(184, 74, 57, ${0.65 + glowPulse * 0.25})` : 'rgba(44, 63, 82, 0.78)';
  ctx.lineWidth = clickable ? 1.45 : 1.25;
  ctx.setLineDash([5, 3]);
  ctx.beginPath(); ctx.roundRect(x - bw/2, y - bh/2, bw, bh, 7); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#2C3F52';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sub) {
    ctx.font = `700 13px ${HAND_FONT}`;
    ctx.fillText(displayTitle, x, y - 7);
    ctx.font = `600 10.5px ${HAND_FONT}`;
    ctx.fillStyle = 'rgba(44, 63, 82, 0.82)';
    ctx.fillText(sub, x, y + 8.5);
  } else {
    ctx.font = `700 11.5px ${HAND_FONT}`;
    ctx.fillText(displayTitle, x, y + 0.5);
  }
  ctx.restore();
  return { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh };
}

export function drawTracingPoiPin(x, y, title, glowPulse = 0.5, clickable = false) {
  ctx.save();
  const displayTitle = title;
  ctx.font = `700 11px ${HAND_FONT}`;
  const tw = ctx.measureText(displayTitle).width;
  const bw = tw + 22, bh = 21;

  if (clickable) {
    ctx.save();
    ctx.fillStyle = `rgba(184, 74, 57, ${0.11 + glowPulse * 0.10})`;
    ctx.beginPath(); ctx.roundRect(x - bw/2 - 5, y - bh/2 - 5, bw + 10, bh + 10, 99); ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(252, 249, 241, 0.96)';
  ctx.strokeStyle = clickable ? `rgba(184, 74, 57, ${0.65 + glowPulse * 0.25})` : 'rgba(44, 63, 82, 0.72)';
  ctx.lineWidth = clickable ? 1.3 : 1.1;
  ctx.setLineDash([3, 2]);
  ctx.beginPath(); ctx.roundRect(x - bw/2, y - bh/2, bw, bh, 99); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = clickable ? '#B84A39' : '#2C3F52';
  ctx.beginPath(); ctx.arc(x - bw/2 + 8, y, 2.6, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = '#2C3F52';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(displayTitle, x + 3, y + 0.5);
  ctx.restore();
  return { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh };
}
