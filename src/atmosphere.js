import { G, ctx, cam } from './state.js';
import { gridToScreen } from './camera.js';

// ============================================================
// LIVING 1620s ATMOSPHERE (Zero-Cost Procedural Canvas Polish)
// Viewport-culled water glints, village hearth smoke wisps,
// and distant fine-ink coastal birds gliding over Daofeng Lagoon.
// ============================================================
const HEARTH_ORIGINS = [
  { gx: 40.3, gy: 34.4, phase: 0.0 },  // 麻豆社主屋旁炊煙
  { gx: 45.7, gy: 34.4, phase: 2.1 },  // 麻豆社公廨旁香煙
  { gx: 32.3, gy: 47.4, phase: 4.3 },  // 蕭壠社炊煙
  { gx: 68.1, gy: 52.6, phase: 1.4 },  // 目加溜灣社炊煙
];

const WATER_GLINTS = [
  { gx: 47.5, gy: 50.2, ph: 0.2 }, { gx: 51.4, gy: 49.6, ph: 1.7 },
  { gx: 55.2, gy: 48.9, ph: 3.1 }, { gx: 44.0, gy: 52.0, ph: 4.5 },
  { gx: 59.0, gy: 47.2, ph: 2.3 }, { gx: 31.0, gy: 24.5, ph: 0.8 },
  { gx: 26.5, gy: 28.0, ph: 2.9 }, { gx: 21.0, gy: 32.5, ph: 5.1 },
  { gx: 23.0, gy: 16.5, ph: 3.8 }, { gx: 17.5, gy: 25.0, ph: 1.2 },
  { gx: 36.2, gy: 22.8, ph: 4.1 }, { gx: 29.0, gy: 35.0, ph: 0.5 },
];

const SEA_BIRDS = [
  { baseGx: 18, baseGy: 28, speedGx: 0.52, speedGy: -0.22, span: 44, phase: 0.0, size: 1.0 },
  { baseGx: 16.5, baseGy: 29.4, speedGx: 0.52, speedGy: -0.22, span: 44, phase: 1.1, size: 0.82 },
  { baseGx: 34, baseGy: 48, speedGx: 0.42, speedGy: 0.16, span: 48, phase: 2.6, size: 0.9 },
  { baseGx: 35.4, baseGy: 46.8, speedGx: 0.42, speedGy: 0.16, span: 48, phase: 3.5, size: 0.74 },
  { baseGx: 24, baseGy: 14, speedGx: 0.46, speedGy: 0.20, span: 46, phase: 4.8, size: 0.86 },
];

export function drawWaterSunGlints() {
  if (G.tracingAlpha > 0.75) return;
  const t = G.elapsed;
  const z = cam.zoom;
  const fade = 1 - G.tracingAlpha * 0.85;
  ctx.save();
  ctx.lineCap = 'round';
  for (const g of WATER_GLINTS) {
    const p = gridToScreen(g.gx, g.gy);
    if (p.x < -30 || p.x > G.viewW + 30 || p.y < -30 || p.y > G.viewH + 30) continue;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.65 + g.ph);
    if (pulse < 0.28) continue;
    const alpha = (pulse - 0.28) * 0.58 * fade;
    const len = (8 + pulse * 7) * z;
    const drift = Math.sin(t * 0.8 + g.ph) * 3.5 * z;
    ctx.strokeStyle = `rgba(255, 252, 240, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.35 * z;
    ctx.beginPath();
    ctx.moveTo(p.x - len * 0.5 + drift, p.y);
    ctx.quadraticCurveTo(p.x + drift, p.y - 1.1 * z, p.x + len * 0.5 + drift, p.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHearthSmokeAndSeaBirds() {
  if (G.tracingAlpha > 0.75) return;
  const t = G.elapsed;
  const z = cam.zoom;
  const fade = 1 - G.tracingAlpha * 0.9;

  ctx.save();
  // 1. Soft pale-ink village hearth smoke wisps rising gently in the coastal breeze
  for (const h of HEARTH_ORIGINS) {
    const base = gridToScreen(h.gx, h.gy);
    if (base.x < -80 || base.x > G.viewW + 80 || base.y < -80 || base.y > G.viewH + 140) continue;
    const baseY = base.y - 68 * z;
    for (let i = 0; i < 4; i++) {
      const life = ((t * 0.22 + h.phase + i * 0.25) % 1);
      const rise = life * 48 * z;
      const windX = (life * 16 + Math.sin(t * 1.2 + h.phase + life * 4.5) * 4.5) * z;
      const r = (3.5 + life * 9.5) * z;
      const alpha = Math.sin(life * Math.PI) * 0.16 * fade;
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(116, 110, 98, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(base.x + windX, baseY - rise, r * 1.15, r * 0.78, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Distant fine-ink coastal birds gliding across Daofeng Lagoon & Wanli Creek
  ctx.strokeStyle = `rgba(46, 42, 38, ${(0.42 * fade).toFixed(3)})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.0, 1.25 * z);
  for (const b of SEA_BIRDS) {
    const cycle = (t * 0.8 + b.phase * 5) % b.span;
    const gx = b.baseGx + b.speedGx * cycle;
    const gy = b.baseGy + b.speedGy * cycle;
    const p = gridToScreen(gx, gy);
    const skyY = p.y - 84 * z;
    if (p.x < -30 || p.x > G.viewW + 30 || skyY < -30 || skyY > G.viewH + 30) continue;
    const flap = Math.sin(t * 5.2 + b.phase * 2.7) * 2.8 * b.size * z;
    const wing = 5.5 * b.size * z;
    ctx.beginPath();
    ctx.moveTo(p.x - wing, skyY - flap);
    ctx.quadraticCurveTo(p.x - wing * 0.45, skyY - 2.2 * b.size * z, p.x, skyY);
    ctx.quadraticCurveTo(p.x + wing * 0.45, skyY - 2.2 * b.size * z, p.x + wing, skyY - flap);
    ctx.stroke();
  }
  ctx.restore();
}
