import { G, TW, TH, ctx, cam, waterRipples, dustPuffs, RACE_START, RACE_END } from './state.js';
import { gridToScreen } from './camera.js';
import { getVisibleGridBounds, buildTerrainCache } from './world-map.js';

export function drawExpandedWatercolorTerrain() {
  if (!G.terrainCache) buildTerrainCache();
  const z = cam.zoom;
  const b = getVisibleGridBounds(3);

  // A. Gentle warm sage meadow washes (soft non-grid watercolor pools)
  ctx.save();
  ctx.fillStyle = 'rgba(182, 198, 148, 0.16)';
  ctx.beginPath();
  for (const [mx, my] of G.terrainCache.meadow) {
    if (mx < b.minX || mx > b.maxX || my < b.minY || my > b.maxY) continue;
    const p = gridToScreen(mx, my);
    const rx = TW * 1.15 * z, ry = TH * 1.15 * z;
    ctx.moveTo(p.x + rx, p.y);
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Soft feathered radial village clearings (ZERO abrupt oval borders!)
  const greenHubs = [[43.0, 37.0, 8.2], [34.0, 50.0, 7.6], [66.8, 57.6, 8.0], [25.4, 12.2, 5.2]];
  for (const [cx, cy, r] of greenHubs) {
    const p = gridToScreen(cx, cy);
    const rx = r * TW * 0.56 * z;
    if (p.x + rx < -40 || p.x - rx > G.viewW + 40 || p.y + rx < -40 || p.y - rx > G.viewH + 40) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    g.addColorStop(0, 'rgba(158, 184, 124, 0.24)');
    g.addColorStop(0.6, 'rgba(158, 184, 124, 0.11)');
    g.addColorStop(1, 'rgba(158, 184, 124, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // B. Exact Contour-Clipped Watercolor Sandy Shore (iso = 0.26), Shallow Lagoon (iso = 0.50), Deep Sea (iso = 0.76)
  const drawIsoFill = (iso, fillStyle) => {
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    for (const cell of G.terrainCache.isoPolys[iso]) {
      if (cell.x < b.minX || cell.x > b.maxX || cell.y < b.minY || cell.y > b.maxY) continue;
      const poly = cell.poly;
      for (let i = 0; i < poly.length; i++) {
        const p = gridToScreen(poly[i][0], poly[i][1]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    }
    ctx.fill();
  };

  drawIsoFill(0.26, 'rgba(226, 210, 174, 0.72)');
  drawIsoFill(0.50, '#B4D4D6');
  drawIsoFill(0.76, 'rgba(122, 168, 182, 0.36)');
  drawIsoFill(0.92, 'rgba(92, 140, 158, 0.22)');

  // Soft watercolor sea-mist gradient along outer western & eastern edges (eliminates hard cut ocean blocks!)
  ctx.save();
  const westEdge = gridToScreen(6, 46);
  const seaGrad = ctx.createLinearGradient(westEdge.x - 120 * z, 0, westEdge.x + 260 * z, 0);
  seaGrad.addColorStop(0, 'rgba(244, 239, 226, 0.52)');
  seaGrad.addColorStop(0.45, 'rgba(162, 198, 206, 0.14)');
  seaGrad.addColorStop(1, 'rgba(162, 198, 206, 0)');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, G.viewW, G.viewH);
  ctx.restore();

  // C. Soft Hand-Drawn Upland Rice Fields (gentle feathered earth wash + swaying curved shoots, ZERO floating zigzag VVV!)
  ctx.save();
  ctx.lineCap = 'round';
  for (const [cx, cy] of G.cropPatches) {
    const p = gridToScreen(cx, cy);
    if (p.x < -90 || p.x > G.viewW + 90 || p.y < -90 || p.y > G.viewH + 90) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.5);
    const rg = ctx.createRadialGradient(0, 0, 4 * z, 0, 0, 30 * z);
    rg.addColorStop(0, 'rgba(214, 192, 134, 0.36)');
    rg.addColorStop(1, 'rgba(214, 192, 134, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(0, 0, 30 * z, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(108, 118, 72, 0.36)';
    ctx.lineWidth = 0.85 * z;
    const sway = Math.sin(G.elapsed * 1.4 + cx * 0.7) * 1.0 * z;
    for (let i = -2; i <= 2; i++) {
      const ox = (i * 8.4 + ((i * 11) % 5)) * z;
      const oy = (((i * 7) % 3) - 1) * 3.2 * z;
      ctx.beginPath();
      ctx.moveTo(p.x + ox, p.y + oy + 1 * z);
      ctx.quadraticCurveTo(p.x + ox + 1.5 * z + sway, p.y + oy - 3.5 * z, p.x + ox + 3.2 * z + sway, p.y + oy - 5.2 * z);
      ctx.stroke();
    }
  }
  ctx.restore();

  // D. Variable-Weight Hand-Inked Coastline (Exact iso=0.50 Marching Squares Contour!)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const chain of G.shorelineChains) {
    ctx.strokeStyle = 'rgba(36, 33, 28, 0.54)';
    ctx.lineWidth = 1.2 * z;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < chain.length; i++) {
      const p = gridToScreen(chain[i][0], chain[i][1]);
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(30, 27, 24, 0.68)';
    ctx.lineWidth = 1.95 * z;
    ctx.beginPath();
    for (let i = 0; i < chain.length - 1; i++) {
      if ((i % 7) > 2) continue;
      const p0 = gridToScreen(chain[i][0], chain[i][1]);
      const p1 = gridToScreen(chain[i+1][0], chain[i+1][1]);
      if (p0.x < -60 && p1.x < -60) continue;
      if (p0.x > G.viewW + 60 && p1.x > G.viewW + 60) continue;
      if (p0.y < -60 && p1.y < -60) continue;
      if (p0.y > G.viewH + 60 && p1.y > G.viewH + 60) continue;
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // E. Diagonal Lagoon Water Wave Hatching & Organic Jittered Density-Graded Grass Tufts (ZERO grid stamping!)
  ctx.save();
  ctx.lineCap = 'round';
  const hash01 = (a, b) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const drawTuft = (item, isWave) => {
      const { x, y, h2 } = item;
      const p = gridToScreen(item.gx, item.gy);
      if (p.x < -50 || p.x > G.viewW + 50 || p.y < -50 || p.y > G.viewH + 50) return;
      if (isWave) {
        const drift = Math.sin(G.elapsed * 1.15 + x * 0.55 + y * 0.4) * 3.0 * z;
        const sc = (0.8 + h2 * 0.45) * z;
        ctx.strokeStyle = 'rgba(42, 82, 98, 0.26)';
        ctx.lineWidth = 0.9 * z;
        ctx.beginPath();
        ctx.moveTo(p.x - 12*sc + drift, p.y + 1.4*sc);
        ctx.quadraticCurveTo(p.x - 3*sc + drift, p.y - 2.0*sc, p.x + 6*sc + drift, p.y + 0.4*sc);
        ctx.moveTo(p.x - 5*sc + drift, p.y + 5.2*sc);
        ctx.lineTo(p.x + 10*sc + drift, p.y + 3.0*sc);
        ctx.stroke();
      } else {
        const nearShore = item.nearShore;
        {
          const h3 = item.h3;
          const h4 = item.h4;
          const sc = (0.72 + h2 * 0.56) * z;
          const lean = (h3 - 0.5) * 0.44;
          const variant = Math.floor(h4 * 5);
          ctx.save();
          ctx.translate(p.x + (h3 - 0.5) * 14 * z, p.y + (h4 - 0.5) * 7 * z);
          ctx.rotate(lean);
          ctx.strokeStyle = nearShore ? 'rgba(78, 96, 58, 0.48)' : 'rgba(72, 88, 56, 0.38)';
          ctx.lineWidth = (0.85 + h3 * 0.3) * z;
          ctx.beginPath();
          if (variant === 0) {
            // Variant 0: graceful 2-blade curved sprout
            ctx.moveTo(-1.2*sc, 0); ctx.quadraticCurveTo(-3.2*sc, -3.6*sc, -5.0*sc, -6.2*sc);
            ctx.moveTo(1.2*sc, 0.5*sc); ctx.quadraticCurveTo(2.4*sc, -2.5*sc, 4.2*sc, -4.0*sc);
          } else if (variant === 1) {
            // Variant 1: asymmetric leaning 3-blade clump with varied heights
            ctx.moveTo(-3.4*sc, 0.4*sc); ctx.quadraticCurveTo(-5.2*sc, -2.4*sc, -6.5*sc, -4.0*sc);
            ctx.moveTo(-0.4*sc, 0.6*sc); ctx.quadraticCurveTo(0.8*sc, -4.0*sc, 2.2*sc, -6.8*sc);
            ctx.moveTo(2.8*sc, 0.2*sc); ctx.quadraticCurveTo(4.6*sc, -2.0*sc, 5.4*sc, -3.5*sc);
          } else if (variant === 2) {
            // Variant 2: low meadow blades + tiny botanical wildflower / clover dot
            ctx.moveTo(-2.5*sc, 0.4*sc); ctx.quadraticCurveTo(-3.8*sc, -2.4*sc, -4.5*sc, -4.4*sc);
            ctx.moveTo(1.6*sc, 0.2*sc); ctx.quadraticCurveTo(3.0*sc, -2.8*sc, 4.8*sc, -5.2*sc);
            ctx.stroke();
            ctx.fillStyle = h3 > 0.5 ? 'rgba(202, 168, 92, 0.52)' : 'rgba(184, 114, 96, 0.44)';
            ctx.beginPath(); ctx.arc(4.8*sc, -5.5*sc, 1.35*z, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath();
          } else if (variant === 3) {
            // Variant 3: wide low 4-blade riverbank sedge
            ctx.moveTo(-4.8*sc, 0.6*sc); ctx.lineTo(-6.8*sc, -2.6*sc);
            ctx.moveTo(-1.6*sc, 0.5*sc); ctx.quadraticCurveTo(-2.2*sc, -2.8*sc, -3.0*sc, -5.0*sc);
            ctx.moveTo(1.5*sc, 0.6*sc); ctx.quadraticCurveTo(2.6*sc, -2.2*sc, 3.8*sc, -4.4*sc);
            ctx.moveTo(4.4*sc, 0.4*sc); ctx.lineTo(6.6*sc, -2.2*sc);
          } else {
            // Variant 4: subtle earth stipple + single swaying grass stalk
            ctx.moveTo(0, 0.5*sc); ctx.quadraticCurveTo(2.6*sc, -3.5*sc, 5.2*sc, -6.4*sc);
            ctx.moveTo(-3.5*sc, 1.2*sc); ctx.lineTo(-1.8*sc, 1.0*sc);
          }
          ctx.stroke();
          ctx.restore();
        }
      }
  };
  for (const item of G.terrainCache.waves) {
    if (item.x >= b.minX && item.x <= b.maxX && item.y >= b.minY && item.y <= b.maxY) drawTuft(item, true);
  }
  for (const item of G.terrainCache.grass) {
    if (item.x >= b.minX && item.x <= b.maxX && item.y >= b.minY && item.y <= b.maxY) drawTuft(item, false);
  }
  ctx.restore();

  // F. Subtle Classical Water Cartography Watermark inside Dafeng Lagoon
  if (G.tracingAlpha < 0.7) {
    const lp = gridToScreen(20.0, 32.0);
    if (lp.x > -100 && lp.x < G.viewW + 100 && lp.y > 40 && lp.y < G.viewH - 40) {
      ctx.save();
      ctx.globalAlpha = (1 - G.tracingAlpha) * 0.44;
      ctx.font = `700 ${Math.round(15 * z)}px "Kaiti TC", "STKaiti", "Noto Serif TC", serif`;
      ctx.fillStyle = '#2B5366';
      ctx.textAlign = 'center';
      ctx.fillText('倒 風 內 海', lp.x, lp.y);
      ctx.restore();
    }
    const sp = gridToScreen(13.2, 39.6);
    if (sp.x > -80 && sp.x < G.viewW + 80 && sp.y > 40 && sp.y < G.viewH - 40) {
      ctx.save();
      ctx.globalAlpha = (1 - G.tracingAlpha) * 0.44;
      ctx.font = `700 ${Math.round(11 * z)}px "Kaiti TC", "STKaiti", "Noto Serif TC", serif`;
      ctx.fillStyle = '#6E5E42';
      ctx.textAlign = 'center';
      ctx.fillText('外海沙洲', sp.x, sp.y);
      ctx.restore();
    }
  }
}

export function drawVillageFeaturesAndPaths() {
  const z = cam.zoom;

  // (A) 蕭壠社「鬥走」淡土虛線跑道（去除厚重矩形塊感，保留完整鬥走起終點標示）
  const sp1 = gridToScreen(RACE_START.gx, RACE_START.gy - 0.5);
  const sp2 = gridToScreen(RACE_END.gx, RACE_END.gy - 0.5);
  ctx.save();
  ctx.strokeStyle = 'rgba(202, 182, 138, 0.28)';
  ctx.lineWidth = 28 * z;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sp1.x, sp1.y); ctx.lineTo(sp2.x, sp2.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(72, 62, 48, 0.42)';
  ctx.lineWidth = 1.15 * z;
  ctx.setLineDash([4.5*z, 5.5*z]);
  ctx.beginPath();
  ctx.moveTo(sp1.x, sp1.y - 11*z); ctx.lineTo(sp2.x, sp2.y - 11*z);
  ctx.moveTo(sp1.x, sp1.y + 11*z); ctx.lineTo(sp2.x, sp2.y + 11*z);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start chalk mark & bamboo finish stakes with Siraya red ribbon
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.85)'; ctx.lineWidth = 1.8 * z;
  ctx.beginPath(); ctx.moveTo(sp1.x, sp1.y - 14*z); ctx.lineTo(sp1.x, sp1.y + 14*z); ctx.stroke();
  ctx.strokeStyle = '#1E1B18'; ctx.lineWidth = 1.6 * z;
  ctx.beginPath();
  ctx.moveTo(sp2.x, sp2.y - 14*z); ctx.lineTo(sp2.x, sp2.y - 31*z);
  ctx.moveTo(sp2.x, sp2.y + 14*z); ctx.lineTo(sp2.x, sp2.y - 4*z);
  ctx.stroke();
  ctx.strokeStyle = '#B84A39'; ctx.lineWidth = 1.7 * z;
  ctx.beginPath();
  ctx.moveTo(sp2.x, sp2.y - 28*z); ctx.quadraticCurveTo(sp2.x + 8*z, sp2.y - 24*z, sp2.x + 12*z, sp2.y - 27*z);
  ctx.stroke();
  ctx.restore();

  // (B) 目加溜灣社「姑待酒甕」宴客庭院
  const bp = gridToScreen(65.9, 56.6);
  ctx.save();
  // jars sit directly on the grass with only their own ground shadows
  for (const [ox, oy, r] of [[-11, -3, 9.5], [8, 1, 7.6]]) {
    // ground shadow first
    ctx.fillStyle = 'rgba(60, 48, 34, 0.28)';
    ctx.beginPath(); ctx.ellipse(bp.x + (ox + 2)*z, bp.y + (oy + r*0.95)*z, r*0.95*z, r*0.3*z, 0, 0, Math.PI*2); ctx.fill();
    ctx.save(); ctx.translate(bp.x + ox*z, bp.y + oy*z);
    ctx.fillStyle = 'rgba(184,125,86,0.85)'; ctx.strokeStyle = 'rgba(94,72,52,0.55)'; ctx.lineWidth = 0.8 * z;
    ctx.beginPath();
    ctx.moveTo(-r*0.45*z, -r*1.25*z); ctx.lineTo(r*0.45*z, -r*1.25*z);
    ctx.quadraticCurveTo(r*1.05*z, -r*0.4*z, r*0.85*z, r*0.7*z);
    ctx.quadraticCurveTo(0, r*1.15*z, -r*0.85*z, r*0.7*z);
    ctx.quadraticCurveTo(-r*1.05*z, -r*0.4*z, -r*0.45*z, -r*1.25*z);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(94,72,52,0.5)';
    ctx.beginPath(); ctx.ellipse(0, -r*1.25*z, r*0.45*z, r*0.16*z, 0, 0, Math.PI*2); ctx.fill();
    // rim + belly highlight + rope band: reads as a wine jar
    ctx.strokeStyle = 'rgba(94,72,52,0.75)'; ctx.lineWidth = 1.1 * z;
    ctx.beginPath(); ctx.ellipse(0, -r*1.25*z, r*0.5*z, r*0.2*z, 0, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,90,58,0.65)';
    ctx.beginPath(); ctx.moveTo(-r*0.92*z, -r*0.15*z); ctx.quadraticCurveTo(0, r*0.18*z, r*0.92*z, -r*0.15*z); ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,220,0.35)';
    ctx.beginPath(); ctx.ellipse(-r*0.38*z, -r*0.25*z, r*0.2*z, r*0.5*z, 0.25, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // (C) Land-Only Curved Dotted Footpaths (guides eye naturally from Madou -> Wanli Creek -> Bakaloan!)
  const landTrails = [
    // Madou Plaza -> Madou Harbor Pier (north-northwest dry path)
    [[43.0, 38.0], [39.2, 36.8], [35.4, 33.4], [31.2, 29.8]],
    // Madou Plaza -> East Meadow Deer Pit
    [[43.6, 38.0], [46.0, 36.4], [47.8, 32.8]],
    // Main Vertical Slice Trail: Madou Plaza -> Prairie Deer -> Wanli Creek North Ferry Bank
    [[43.4, 39.2], [45.6, 42.2], [48.2, 45.2], [51.0, 47.8]],
    // Main Vertical Slice Trail: Wanli Creek South Bank -> Bakaloan Village Courtyard
    [[55.8, 53.2], [59.4, 55.2], [62.2, 56.6], [64.4, 57.6]],
    // Madou Southwest Path -> Sialong Village
    [[42.2, 39.6], [39.4, 43.2], [36.8, 46.6], [34.8, 49.6]]
  ];
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 72, 58, 0.44)';
  ctx.lineWidth = 1.45 * z;
  ctx.lineCap = 'round';
  ctx.setLineDash([4.5 * z, 5.5 * z]);
  for (const trail of landTrails) {
    ctx.beginPath();
    for (let i = 0; i < trail.length; i++) {
      const p = gridToScreen(trail[i][0], trail[i][1]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else {
        const prev = gridToScreen(trail[i-1][0], trail[i-1][1]);
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + p.x)/2, (prev.y + p.y)/2);
        if (i === trail.length - 1) ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWaterRipplesAndDust() {
  const z = cam.zoom;
  for (const rp of waterRipples) {
    const p = gridToScreen(rp.gx, rp.gy);
    if (p.x < -80 || p.x > G.viewW + 80 || p.y < -80 || p.y > G.viewH + 80) continue;
    ctx.save();
    ctx.translate(p.x, p.y + 3 * z);
    ctx.lineCap = 'round';

    if (rp.type === 'wake') {
      // Crisp delicate semi-transparent V-shaped water wake chevrons trailing behind raft!
      const ang = rp.angle || 0;
      ctx.rotate(ang);
      const spread = (11 + rp.r * 0.85) * z;
      const tailLen = (16 + rp.r * 0.85) * z;
      const alpha = Math.max(0, rp.life * 0.78);
      ctx.strokeStyle = `rgba(252, 250, 244, ${alpha})`;
      ctx.lineWidth = 1.45 * z;
      ctx.beginPath();
      ctx.moveTo(-5 * z, -2.2 * z);
      ctx.quadraticCurveTo(-tailLen * 0.55, -spread * 0.55, -tailLen, -spread);
      ctx.moveTo(-5 * z, 2.2 * z);
      ctx.quadraticCurveTo(-tailLen * 0.55, spread * 0.55, -tailLen, spread);
      ctx.stroke();

      // Secondary wispy ink-teal inner chevron
      ctx.strokeStyle = `rgba(42, 86, 102, ${alpha * 0.56})`;
      ctx.lineWidth = 0.95 * z;
      ctx.beginPath();
      ctx.moveTo(-9 * z, -spread * 0.34);
      ctx.lineTo(-tailLen * 0.92, -spread * 0.72);
      ctx.moveTo(-9 * z, spread * 0.34);
      ctx.lineTo(-tailLen * 0.92, spread * 0.72);
      ctx.stroke();
    } else {
      // Hand-drawn broken splash arcs + tiny spray droplets on land->water entry
      const a = Math.max(0, rp.life);
      ctx.strokeStyle = `rgba(252, 250, 244, ${a * 0.82})`;
      ctx.lineWidth = 1.35 * z;
      ctx.beginPath();
      ctx.ellipse(0, 0, rp.r * z, rp.r * 0.42 * z, 0, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, rp.r * 0.86 * z, rp.r * 0.36 * z, 0, Math.PI + 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      ctx.fillStyle = `rgba(252, 250, 244, ${a * 0.78})`;
      for (const [dx, dy] of [[-0.8, -0.35], [0.85, -0.25], [-0.45, 0.35], [0.5, 0.38]]) {
        ctx.beginPath();
        ctx.arc(dx * rp.r * z, dy * rp.r * 0.55 * z, 1.35 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  for (const dp of dustPuffs) {
    const p = gridToScreen(dp.gx, dp.gy);
    ctx.save();
    ctx.fillStyle = `rgba(150, 138, 116, ${dp.life * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2 * z, dp.r * z, dp.r * 0.45 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawCoastalProps() {
  const z = cam.zoom;

  // Timber & Bamboo Piers right at Madou Harbor & Wanli Ferry shorelines
  for (const [gx, gy] of [[28.8, 28.0], [52.4, 49.4]]) {
    const p = gridToScreen(gx, gy);
    if (p.x < -80 || p.x > G.viewW + 80 || p.y < -80 || p.y > G.viewH + 80) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#D8C299'; ctx.strokeStyle = '#1E1B18'; ctx.lineWidth = 1.35 * z;
    ctx.beginPath();
    ctx.moveTo(-22*z, -3*z); ctx.lineTo(14*z, -13*z); ctx.lineTo(24*z, -6*z); ctx.lineTo(-12*z, 5*z);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (let i = -14; i <= 12; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i*z, (-3 - i*0.28)*z); ctx.lineTo((i+9)*z, (3 - i*0.28)*z);
      ctx.stroke();
    }
    ctx.fillStyle = '#9E7E52';
    ctx.fillRect(-20*z, -12*z, 3.5*z, 14*z); ctx.strokeRect(-20*z, -12*z, 3.5*z, 14*z);
    ctx.fillRect(14*z, -21*z, 3.5*z, 14*z); ctx.strokeRect(14*z, -21*z, 3.5*z, 14*z);
    ctx.restore();
  }

  // Curved Bamboo Tidal Fishing Weirs (竹滬魚柵 at Maogangwei Estuary & Madou Harbor Lagoon)
  for (const [gx, gy] of [[22.4, 11.4], [23.6, 13.8], [21.2, 15.6], [28.6, 25.4]]) {
    const p = gridToScreen(gx, gy);
    if (p.x < -60 || p.x > G.viewW + 60 || p.y < -60 || p.y > G.viewH + 60) continue;
    ctx.save();
    ctx.strokeStyle = '#1E1B18'; ctx.lineWidth = 1.35 * z;
    for (let i = -3; i <= 3; i++) {
      const sx = p.x + i * 7 * z;
      const sy = p.y + Math.abs(i) * 2.2 * z;
      ctx.beginPath(); ctx.moveTo(sx, sy + 2*z); ctx.lineTo(sx, sy - 13*z); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(138, 114, 78, 0.9)'; ctx.lineWidth = 1.35 * z;
    ctx.beginPath();
    ctx.moveTo(p.x - 21*z, p.y - 2*z); ctx.quadraticCurveTo(p.x, p.y - 11*z, p.x + 21*z, p.y - 2*z);
    ctx.stroke();
    ctx.restore();
  }

  // East Meadow Easter Egg: 覆草獵鹿窟
  const pit = G.WORLD.easterEggs.deerPit;
  const pp = gridToScreen(pit.gx, pit.gy);
  if (pp.x > -60 && pp.x < G.viewW + 60 && pp.y > -60 && pp.y < G.viewH + 60) {
    ctx.save();
    ctx.translate(pp.x, pp.y);
    // Covered deer pit: dark hollow centre, straw/branch cover, grass at the rim
    ctx.fillStyle = 'rgba(122, 96, 62, 0.55)';
    ctx.beginPath(); ctx.ellipse(0, 1.5*z, 20*z, 10*z, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(52, 40, 26, 0.82)';
    ctx.beginPath(); ctx.ellipse(0, 0, 15.5*z, 7.4*z, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(30, 22, 14, 0.9)';
    ctx.beginPath(); ctx.ellipse(0, 0.6*z, 11.5*z, 5.2*z, 0, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(168, 138, 84, 0.95)'; ctx.lineWidth = 1.5 * z; ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      // straw cover only fringing the rim — centre stays a dark open hollow
      ctx.beginPath();
      ctx.moveTo((-17 + i*2.2)*z, (-4.5 + Math.abs(i)*1.1)*z);
      ctx.quadraticCurveTo((i*2)*z, (-8.5 + Math.abs(i))*z, (17 - i*2.2)*z, (-3.5 + Math.abs(i)*1.2)*z);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo((-15 + i*3)*z, (6.5 - Math.abs(i)*0.6)*z);
      ctx.quadraticCurveTo((i*1.5)*z, (4.2 - Math.abs(i)*0.4)*z, (15 - i*3)*z, (7 - Math.abs(i)*0.6)*z);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(96, 122, 62, 0.9)'; ctx.lineWidth = 1.4 * z;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35;
      const gx2 = Math.cos(a) * 19 * z, gy2 = Math.sin(a) * 9.5 * z;
      ctx.beginPath();
      ctx.moveTo(gx2, gy2);
      ctx.quadraticCurveTo(gx2 + Math.cos(a) * 3 * z, gy2 - 4.5 * z, gx2 + (Math.cos(a) * 5 + (i % 2 ? 1.6 : -1.6)) * z, gy2 - 7.5 * z);
      ctx.stroke();
    }
    if (!G.state.deerPitFound) {
      const pulse = Math.sin(G.elapsed * 2.4) * 0.5 + 0.5;
      ctx.strokeStyle = `rgba(184, 74, 57, ${0.28 + pulse * 0.42})`;
      ctx.setLineDash([3*z, 3*z]);
      ctx.beginPath(); ctx.ellipse(0, 0, (23 + pulse*4)*z, (11.5 + pulse*2)*z, 0, 0, Math.PI*2); ctx.stroke();
    }
    ctx.restore();
  }
}
