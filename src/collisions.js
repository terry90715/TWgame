import { G, player, dog, introCue, staticObjects, wildlife } from './state.js';
import { sampleWaterField } from './world-map.js';

// Compute side-by-side conversational stand point (never overlaps NPC body!)
export function getNpcStandPoint(npc) {
  // Isometric horizontal offset: (-1.22, +1.12) = ~84px screen-left; (+1.22, -1.12) = ~84px screen-right
  const leftCand  = { gx: npc.gx - 1.22, gy: npc.gy + 1.12 };
  const rightCand = { gx: npc.gx + 1.22, gy: npc.gy - 1.12 };
  const southCand = { gx: npc.gx + 0.6, gy: npc.gy + 1.65 };
  const cands = [leftCand, rightCand, southCand].filter(c => sampleWaterField(c.gx, c.gy) < 0.45);
  if (cands.length === 0) return leftCand;
  cands.sort((a, b) => Math.hypot(a.gx - player.gx, a.gy - player.gy) - Math.hypot(b.gx - player.gx, b.gy - player.gy));
  return cands[0];
}

// Keep Mada & Black Dog firmly separated from EVERY NPC and Deer (zero overlap!)
export function resolveCharacterCollisions(dt) {
  if (!G.WORLD || player.inWater || G.raceState !== 'idle') return;
  const minNpcDist = 1.65;
  for (const npc of G.WORLD.npcs) {
    const dx = player.gx - npc.gx;
    const dy = player.gy - npc.gy;
    const d = Math.hypot(dx, dy);
    if (d < minNpcDist) {
      const push = (minNpcDist - d) * Math.min(1, dt * 16);
      if (d < 0.01) {
        player.gx -= push * 0.72;
        player.gy += push * 0.69;
      } else {
        player.gx += (dx / d) * push;
        player.gy += (dy / d) * push;
      }
    }
    // Keep black dog clear of NPC legs too
    const ddx = dog.gx - npc.gx;
    const ddy = dog.gy - npc.gy;
    const dd = Math.hypot(ddx, ddy);
    if (dd < 1.35 && dd > 0.001) {
      const p2 = (1.35 - dd) * Math.min(1, dt * 12);
      dog.gx += (ddx / dd) * p2;
      dog.gy += (ddy / dd) * p2;
    }
  }
  // Keep Black Dog & Mada cleanly clear of Deer heads/bodies (zero dog-on-deer overlap even zoomed 3x!)
  for (const w of wildlife) {
    if (w.type !== 'deer') continue;
    const ddx = dog.gx - w.gx;
    const ddy = dog.gy - w.gy;
    const dd = Math.hypot(ddx, ddy);
    if (dd < 1.75) {
      // Hard clamp: the follow spring must never park the dog on a deer's back.
      const ux = dd > 0.001 ? ddx / dd : Math.SQRT1_2;
      const uy = dd > 0.001 ? ddy / dd : Math.SQRT1_2;
      dog.gx = w.gx + ux * 1.75;
      dog.gy = w.gy + uy * 1.75;
    }
  }
  // Keep black dog clear of Mada's legs so dog never overlaps into a black blob!
  const pdx = dog.gx - player.gx;
  const pdy = dog.gy - player.gy;
  const pd = Math.hypot(pdx, pdy);
  const minDogDist = player.idlePose === 'pet_dog' ? 0.9 : 1.28;
  if (pd < minDogDist && pd > 0.001) {
    const p3 = (minDogDist - pd) * Math.min(1, dt * 11);
    dog.gx += (pdx / pd) * p3;
    dog.gy += (pdy / pd) * p3;
  }
}

export const BUILDING_TYPES = new Set(['main_house','gongxie','granary']);
export function resolveBuildingCollision(ent) {
  for (const o of staticObjects) {
    if (!BUILDING_TYPES.has(o.type)) continue;
    const rx = 1.55 * (o.scale || 1), ry = 1.15 * (o.scale || 1);
    const dx = ent.gx - o.gx, dy = ent.gy - o.gy;
    if (Math.abs(dx) < rx && Math.abs(dy) < ry) {
      const pushX = rx - Math.abs(dx), pushY = ry - Math.abs(dy);
      if (pushX < pushY) {
        ent.gx = o.gx + (dx >= 0 ? rx : -rx);
        if (ent === player && player.path.length > 0) {
          const ty = player.path[0].gy - ent.gy;
          ent.gy += (ty >= 0 ? 1 : -1) * Math.min(0.16, pushX * 1.35);
        }
      } else {
        ent.gy = o.gy + (dy >= 0 ? ry : -ry);
        if (ent === player && player.path.length > 0) {
          const tx = player.path[0].gx - ent.gx;
          ent.gx += (tx >= 0 ? 1 : -1) * Math.min(0.16, pushY * 1.35);
        }
      }
      if (ent === dog) { dog.vx *= 0.4; dog.vy *= 0.4; }
    }
  }
}
export const VEGETATION_TYPES = { bamboo_grove: 0.92, betel_trees: 0.72, coastal_tree: 0.78 };
export function resolveVegetationCollision(ent) {
  for (const o of staticObjects) {
    const baseR = VEGETATION_TYPES[o.type];
    if (!baseR) continue;
    const r = baseR * (o.scale || 1) + (ent === dog ? 0.28 : 0.34);
    const dx = ent.gx - o.gx, dy = ent.gy - o.gy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const d = Math.sqrt(d2);
      const push = (r - d);
      // At the exact centre dx/dy are 0 (singularity): push out along a fixed diagonal.
      const ux = d > 0.001 ? dx / d : Math.SQRT1_2;
      const uy = d > 0.001 ? dy / d : Math.SQRT1_2;
      ent.gx += ux * push;
      ent.gy += uy * push;
      // Smooth tangential glide so Mada slides around bamboo/trees instead of stalling head-on
      if (ent === player && player.path.length > 0) {
        const tgt = player.path[0];
        const vx = tgt.gx - ent.gx, vy = tgt.gy - ent.gy;
        const t1x = -uy, t1y = ux;
        const dot = vx * t1x + vy * t1y;
        const sign = dot >= -0.05 ? 1 : -1;
        const slide = Math.min(0.18, push * 1.35);
        ent.gx += t1x * sign * slide;
        ent.gy += t1y * sign * slide;
      }
      if (ent === dog) { dog.vx *= 0.55; dog.vy *= 0.55; }
    }
  }
}
export function setPlayerDestination(gx, gy) {
  let tx = Math.max(5.5, Math.min(G.GRID - 6.5, gx));
  let ty = Math.max(5.5, Math.min(G.GRID - 6.5, gy));
  // Never park directly on top of any NPC body — always deflect to clean side-by-side stand point!
  if (G.WORLD && G.WORLD.npcs) {
    for (const npc of G.WORLD.npcs) {
      if (Math.hypot(tx - npc.gx, ty - npc.gy) < 1.35) {
        const sp = getNpcStandPoint(npc);
        tx = sp.gx;
        ty = sp.gy;
        break;
      }
    }
  }
  // Never park inside a tree/bamboo collision radius (would march in place forever)
  for (const o of staticObjects) {
    const baseR = VEGETATION_TYPES[o.type];
    if (!baseR) continue;
    const r = baseR * (o.scale || 1) + 0.55;
    const dx = tx - o.gx, dy = ty - o.gy;
    const d = Math.hypot(dx, dy);
    if (d < r) {
      const ux = d > 0.001 ? dx / d : Math.SQRT1_2;
      const uy = d > 0.001 ? dy / d : Math.SQRT1_2;
      tx = o.gx + ux * r; ty = o.gy + uy * r;
    }
  }
  player.path = [{ gx: tx, gy: ty }];
  player.tapMarker = { gx: tx, gy: ty, life: 1.0 };
  player.hasMoved = true;
  introCue.active = false;
  player.idleTimer = 0;
  player.idlePose = 'normal';
  dog.sitting = false;
}
