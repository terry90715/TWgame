import { G, TW, TH, cam, sprites } from './state.js';

// ============================================================
// ISOMETRIC PROJECTION & CAMERA BOUNDS (ZERO WHITE DEAD ZONE!)
// ============================================================
export function gridToWorld(gx, gy) {
  return {
    wx: (gx - gy) * (TW / 2),
    wy: (gx + gy) * (TH / 2)
  };
}
export function gridToScreen(gx, gy) {
  const { wx, wy } = gridToWorld(gx, gy);
  return {
    x: G.viewW / 2 + (wx + cam.x) * cam.zoom,
    y: G.viewH * 0.46 + (wy + cam.y) * cam.zoom + cam.safeOffsetY
  };
}
export function screenToGrid(sx, sy) {
  const wx = (sx - G.viewW / 2) / cam.zoom - cam.x;
  const wy = (sy - G.viewH * 0.46 - cam.safeOffsetY) / cam.zoom - cam.y;
  return {
    gx: (wx / (TW / 2) + wy / (TH / 2)) / 2,
    gy: (wy / (TH / 2) - wx / (TW / 2)) / 2
  };
}

// Keep camera smoothly clamped inside the painted 84x84 world so empty void never enters viewport
export function clampCameraTarget(tx, ty) {
  // World center gx=42, gy=42 => wx=0, wy=42*36=1512
  const minWx = -1260, maxWx = 960;
  const minWy = 540, maxWy = 2420;
  const clampedWx = Math.max(minWx, Math.min(maxWx, -tx));
  const clampedWy = Math.max(minWy, Math.min(maxWy, -ty));
  return { x: -clampedWx, y: -clampedWy };
}

export function centerCameraOn(gx, gy, instant = false) {
  const { wx, wy } = gridToWorld(gx, gy);
  const c = clampCameraTarget(-wx, -wy);
  cam.targetX = c.x;
  cam.targetY = c.y;
  if (instant) { cam.x = cam.targetX; cam.y = cam.targetY; cam.vx = 0; cam.vy = 0; }
}

// ============================================================
// UNIFIED HEIGHT-BASED SPRITE DIMENSIONS (ZERO GIANT NPC / SHRINKING RAFT!)
// ============================================================
export function getSpriteDims(spriteKey, scale = 1) {
  const info = G.MANIFEST && G.MANIFEST.sprites[spriteKey];
  const img = sprites[spriteKey];
  if (!info || !img || !img.naturalWidth) return null;
  const srcW = (info.frames > 1 && info.frameW) ? info.frameW : img.naturalWidth;
  const srcH = (info.frames > 1 && info.frameH) ? info.frameH : img.naturalHeight;
  let w, h;
  if (info.displayH) {
    h = info.displayH * scale;
    w = h * (srcW / srcH);
  } else {
    w = (info.displayW || 44) * scale;
    h = w * (srcH / srcW);
  }
  return {
    w, h,
    ax: info.anchorX ?? 0.5,
    ay: info.anchorY ?? 0.88
  };
}
