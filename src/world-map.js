import { G, ctx, staticObjects, wildlife } from './state.js';
import { ANIM_CONFIG, CharacterAnimator } from './animator.js';
import { screenToGrid } from './camera.js';

// ============================================================
// CONTINUOUS 1620s DAFENG LAGOON WATER FIELD + MARCHING SQUARES (84x84)
// 100% Exact Alignment between Rendered Coastline & Bamboo Raft!
// ============================================================
export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), py - (ay + b * vy));
}

export function polylineDist(px, py, pts) {
  let best = 9999;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(px, py, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1]);
    if (d < best) best = d;
  }
  return best;
}

// Evaluate continuous water scalar [0..1] in compass space (u = gx - gy [E+], v = gx + gy [S+])
// >= 0.50 is EXACTLY water; 0.28..0.50 is sandy shore; < 0.28 is grassland
export function evalWaterField(gx, gy) {
  const u = gx - gy; // East positive, West negative
  const v = gx + gy; // South positive, North negative
  const wobble = Math.sin(u * 0.22 + v * 0.14) * 1.45 + Math.cos(u * 0.13 - v * 0.19) * 1.1;

  let w = 0;

  // 1. Open Taiwan Strait (Far West beyond western offshore barrier sandbar, u < -29)
  const openSea = smoothstep(-27.5, -31.5, u + wobble * 0.7);
  w = Math.max(w, openSea);

  // 2. Vast Dafeng Lagoon (倒風內海 — NW to North to West of Madou!)
  const lagEastBound = 5.5 + (v < 46 ? (46 - v) * 0.45 : -(v - 46) * 0.62) + wobble * 1.05;
  const lagSouthBound = (u < -4) ? (73.5 + Math.sin(u * 0.2) * 2.2) : (59.5 - (u + 4) * 0.48);
  const lagInEast = smoothstep(lagEastBound + 2.8, lagEastBound - 2.0, u);
  const lagInSouth = smoothstep(lagSouthBound + 2.8, lagSouthBound - 2.0, v);
  const lagInWest = smoothstep(-28.5, -24.2, u + wobble * 0.6);
  const lagoon = Math.min(lagInEast, lagInSouth, lagInWest);
  w = Math.max(w, lagoon * 0.96);

  // Tidal inlet mouth breaking the western sandbar around v ∈ [69, 77]
  const inletDist = Math.abs(v - 73.0 + Math.sin(u * 0.22) * 1.1);
  const inlet = smoothstep(4.2, 1.8, inletDist) * smoothstep(-20.0, -25.5, u);
  w = Math.max(w, inlet * 0.95);

  // 3. Madou Harbor Cove (麻豆港／水堀頭: north-northwest inlet beside (u=+1, v=58))
  const harborDist = Math.hypot((u - (-2.0)) * 0.85, (v - 56.2) * 0.95);
  w = Math.max(w, smoothstep(5.4, 2.4, harborDist) * 0.92);

  // 4. Madou Creek (麻豆溪／今急水溪 — north of Madou flowing west into Dafeng Lagoon)
  const madouCreekPts = [[40, 56], [26, 59], [16, 61.5], [7, 60.5], [-1.5, 57.5]];
  const dMadouCreek = polylineDist(u, v, madouCreekPts);
  w = Math.max(w, smoothstep(2.9, 1.25, dMadouCreek) * 0.91);

  // 5. Maogangwei Creek Estuary (茅港尾溪口 — northeast shore bay & tributary)
  const maoCreekPts = [[34, 24], [22, 31], [12.5, 36.5], [4.5, 39.0]];
  const dMaoCreek = polylineDist(u, v, maoCreekPts);
  w = Math.max(w, smoothstep(3.4, 1.5, dMaoCreek) * 0.92);

  // 6. Wanli Creek (灣裏溪／今將軍溪中游古道 — organically meandering S-curved river with natural width variation & gentle sandy banks!)
  const wanliPts = [
    [40, 92.5], [29, 97.5], [19, 102.5], [10.5, 101.2],
    [3.5, 104.2], [-3.5, 107.6], [-11.5, 105.0], [-20.5, 108.4], [-38, 111.5]
  ];
  const dWanli = polylineDist(u, v, wanliPts);
  const wanliWidthMod = 1.0 + 0.24 * Math.sin(u * 0.24 + 0.6) + 0.10 * Math.cos(u * 0.42);
  w = Math.max(w, smoothstep(3.85 * wanliWidthMod, 1.55 * wanliWidthMod, dWanli) * 0.93);

  // 7. Western Barrier Sandbar (外海沙洲屏障: elongated sandy island shielding the lagoon)
  const sandbarNorth = [[-27.2, 24], [-26.4, 46], [-26.8, 65]];
  const sandbarSouth = [[-27.0, 81], [-27.8, 98]];
  const dBar = Math.min(polylineDist(u, v, sandbarNorth), polylineDist(u, v, sandbarSouth));
  if (dBar < 2.8) {
    const dryPush = smoothstep(2.8, 1.0, dBar);
    w = Math.min(w, 0.56 - dryPush * 0.44);
  }

  // 8. Protect Dry Village Highlands (guarantee all 6 settlements & NPCs stand solidly on dry land!)
  const dryHighlands = [
    [43.0, 37.0, 7.2], // 麻豆社
    [48.2, 32.0, 3.8], // 東側覆草鹿窟草地
    [30.6, 29.6, 2.2], // 麻豆港碼頭陸岸（唐人漁商）
    [34.0, 50.0, 6.2], // 蕭壠社
    [50.8, 47.4, 2.6], // 灣裏溪北岸渡口（獵人站立岸地）
    [66.8, 57.6, 7.6], // 目加溜灣社（含鬍鬚仔庭院）
    [25.4, 12.2, 3.0]  // 茅港尾溪口北岸（漁人岸地）
  ];
  for (const [cx, cy, r] of dryHighlands) {
    const d = Math.hypot(gx - cx, gy - cy);
    if (d < r) {
      const landPush = smoothstep(r, r * 0.52, d);
      w *= (1 - landPush);
    }
  }

  return Math.max(0, Math.min(1, w));
}

export function sampleWaterField(gx, gy) {
  const x = Math.max(0, Math.min(G.GRID - 0.001, gx));
  const y = Math.max(0, Math.min(G.GRID - 0.001, gy));
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const v00 = G.waterGrid[iy][ix];
  const v10 = G.waterGrid[iy][ix + 1];
  const v01 = G.waterGrid[iy + 1][ix];
  const v11 = G.waterGrid[iy + 1][ix + 1];
  return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
}

// Marching Squares on waterGrid at iso = 0.50 -> exact sub-pixel shoreline chains!
export function buildMarchingSquaresShoreline(iso = 0.5) {
  const segs = [];
  const interp = (v1, v2) => {
    const d = v2 - v1;
    return Math.abs(d) < 1e-6 ? 0.5 : Math.max(0.02, Math.min(0.98, (iso - v1) / d));
  };

  for (let y = 0; y < G.GRID; y++) {
    for (let x = 0; x < G.GRID; x++) {
      const tl = G.waterGrid[y][x];
      const tr = G.waterGrid[y][x + 1];
      const br = G.waterGrid[y + 1][x + 1];
      const bl = G.waterGrid[y + 1][x];
      const idx = (tl >= iso ? 8 : 0) | (tr >= iso ? 4 : 0) | (br >= iso ? 2 : 0) | (bl >= iso ? 1 : 0);
      if (idx === 0 || idx === 15) continue;

      const top    = [x + interp(tl, tr), y];
      const right  = [x + 1, y + interp(tr, br)];
      const bottom = [x + interp(bl, br), y + 1];
      const left   = [x, y + interp(tl, bl)];

      switch (idx) {
        case 1:  segs.push([left, bottom]); break;
        case 2:  segs.push([bottom, right]); break;
        case 3:  segs.push([left, right]); break;
        case 4:  segs.push([top, right]); break;
        case 5:  segs.push([left, top], [bottom, right]); break;
        case 6:  segs.push([top, bottom]); break;
        case 7:  segs.push([left, top]); break;
        case 8:  segs.push([top, left]); break;
        case 9:  segs.push([top, bottom]); break;
        case 10: segs.push([top, right], [left, bottom]); break;
        case 11: segs.push([top, right]); break;
        case 12: segs.push([right, left]); break;
        case 13: segs.push([bottom, right]); break;
        case 14: segs.push([left, bottom]); break;
      }
    }
  }

  const keyOf = p => `${Math.round(p[0]*100)},${Math.round(p[1]*100)}`;
  const adj = new Map();
  segs.forEach((s, i) => {
    const k0 = keyOf(s[0]), k1 = keyOf(s[1]);
    if (!adj.has(k0)) adj.set(k0, []);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k0).push({ idx: i, to: s[1] });
    adj.get(k1).push({ idx: i, to: s[0] });
  });

  const used = new Uint8Array(segs.length);
  G.shorelineChains = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain = [segs[i][0], segs[i][1]];
    let cur = segs[i][1];
    while (true) {
      const nexts = adj.get(keyOf(cur)) || [];
      let picked = null;
      for (const n of nexts) {
        if (!used[n.idx]) { used[n.idx] = 1; picked = n.to; break; }
      }
      if (!picked) break;
      chain.push(picked);
      cur = picked;
    }
    cur = segs[i][0];
    while (true) {
      const nexts = adj.get(keyOf(cur)) || [];
      let picked = null;
      for (const n of nexts) {
        if (!used[n.idx]) { used[n.idx] = 1; picked = n.to; break; }
      }
      if (!picked) break;
      chain.unshift(picked);
      cur = picked;
    }
    if (chain.length >= 3) G.shorelineChains.push(chain);
  }
}

export function buildVellumTexture() {
  const off = document.createElement('canvas');
  off.width = 96; off.height = 96;
  const octx = off.getContext('2d');
  octx.clearRect(0, 0, 96, 96);
  for (let i = 0; i < 65; i++) {
    const x = (i * 37) % 96;
    const y = (i * 61) % 96;
    const len = 5 + (i % 9);
    const ang = ((i * 53) % 180) * Math.PI / 180;
    octx.strokeStyle = (i % 2 === 0) ? 'rgba(130, 118, 98, 0.06)' : 'rgba(255, 255, 255, 0.16)';
    octx.lineWidth = 0.7;
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    octx.stroke();
  }
  G.vellumPattern = ctx.createPattern(off, 'repeat');
}

export function buildWorldMap() {
  G.waterGrid = Array.from({ length: G.GRID + 1 }, (_, y) =>
    Array.from({ length: G.GRID + 1 }, (_, x) => evalWaterField(x, y))
  );
  buildMarchingSquaresShoreline(0.50);

  // Golden-straw upland rice / sugarcane crop patches around settlements
  G.cropPatches = [
    [46.5, 34.0], [47.8, 35.0], [45.0, 40.8], [41.5, 41.2],
    [32.2, 51.8], [33.6, 53.0], [36.2, 52.0],
    [64.0, 59.5], [68.2, 55.2], [69.0, 60.2],
    [28.0, 14.5], [29.5, 15.5], [40.0, 44.5], [48.5, 43.0]
  ];

  // Spacious, Distinct, Zero-Overlap Settlements + Dense Thorny Bamboo & Betel Groves!
  staticObjects.length = 0;
  staticObjects.push(
    // 1. 麻豆社（中偏東高地：三棟代表建築寬敞拉開，長老在公廨前廣場、環植大片莿竹與檳榔）
    { type: 'main_house',   gx: 39.6, gy: 35.2, scale: 1.0 },
    { type: 'gongxie',      gx: 45.2, gy: 35.0, scale: 1.02 },
    { type: 'granary',      gx: 40.0, gy: 39.8, scale: 0.96 },
    { type: 'bamboo_grove', gx: 38.6, gy: 32.2, scale: 1.04 },
    { type: 'bamboo_grove', gx: 41.4, gy: 31.8, scale: 0.98 },
    { type: 'bamboo_grove', gx: 44.2, gy: 31.8, scale: 1.02 },
    { type: 'bamboo_grove', gx: 47.4, gy: 31.4, scale: 0.96 },
    { type: 'bamboo_grove', gx: 49.0, gy: 35.4, scale: 0.98 },
    { type: 'bamboo_grove', gx: 50.4, gy: 40.6, scale: 0.96 },
    { type: 'bamboo_grove', gx: 37.2, gy: 39.6, scale: 0.94 },
    { type: 'betel_trees',  gx: 42.4, gy: 33.4, scale: 0.96 },
    { type: 'betel_trees',  gx: 49.6, gy: 37.4, scale: 1.0 },
    { type: 'betel_trees',  gx: 40.0, gy: 43.2, scale: 0.94 },
    { type: 'betel_trees',  gx: 37.4, gy: 36.6, scale: 0.92 },
    { type: 'betel_trees',  gx: 49.2, gy: 42.8, scale: 0.90 },

    // 2. 麻豆港／水堀頭（麻豆社北側內海岸：濱海林投＋竹叢）
    { type: 'coastal_tree', gx: 32.0, gy: 30.8, scale: 0.96 },
    { type: 'coastal_tree', gx: 30.8, gy: 32.0, scale: 0.90 },
    { type: 'bamboo_grove', gx: 33.4, gy: 31.6, scale: 0.94 },
    { type: 'betel_trees',  gx: 35.4, gy: 33.4, scale: 0.90 },

    // 3. 蕭壠社（西方大社：主屋＋禾間＋寬闊鬥走沙土跑道＋莿竹檳榔林）
    { type: 'main_house',   gx: 31.8, gy: 48.0, scale: 1.0 },
    { type: 'granary',      gx: 36.2, gy: 48.2, scale: 0.94 },
    { type: 'bamboo_grove', gx: 29.8, gy: 48.8, scale: 1.02 },
    { type: 'bamboo_grove', gx: 31.4, gy: 45.4, scale: 0.96 },
    { type: 'bamboo_grove', gx: 34.4, gy: 45.6, scale: 0.94 },
    { type: 'bamboo_grove', gx: 39.2, gy: 49.6, scale: 0.96 },
    { type: 'betel_trees',  gx: 38.2, gy: 47.6, scale: 0.95 },
    { type: 'betel_trees',  gx: 28.8, gy: 50.0, scale: 0.92 },
    { type: 'betel_trees',  gx: 35.6, gy: 56.0, scale: 0.90 },

    // 4. 灣裏溪渡口（南／西南水界兩岸內縮樹叢，絕不壓住渡口或浮於水面）
    { type: 'coastal_tree', gx: 47.4, gy: 46.2, scale: 0.90 },
    { type: 'coastal_tree', gx: 54.4, gy: 44.8, scale: 0.88 },
    { type: 'betel_trees',  gx: 47.8, gy: 48.2, scale: 0.86 },
    { type: 'coastal_tree', gx: 59.6, gy: 52.8, scale: 0.86 },
    { type: 'bamboo_grove', gx: 60.8, gy: 54.2, scale: 0.90 },

    // 5. 目加溜灣社（南方盟友大社：公廨＋禾間＋姑待酒庭院，鬍鬚仔與青年完全無樹葉遮擋）
    { type: 'gongxie',      gx: 67.6, gy: 53.2, scale: 1.0 },
    { type: 'granary',      gx: 61.6, gy: 58.6, scale: 0.95 },
    { type: 'bamboo_grove', gx: 71.8, gy: 52.4, scale: 0.98 },
    { type: 'bamboo_grove', gx: 64.6, gy: 52.6, scale: 0.96 },
    { type: 'bamboo_grove', gx: 66.8, gy: 62.6, scale: 0.96 },
    { type: 'bamboo_grove', gx: 60.2, gy: 61.0, scale: 0.92 },
    { type: 'betel_trees',  gx: 74.2, gy: 57.6, scale: 0.96 },
    { type: 'betel_trees',  gx: 61.4, gy: 55.6, scale: 0.88 },
    { type: 'betel_trees',  gx: 69.6, gy: 62.2, scale: 0.90 },

    // 6. 茅港尾溪口（東北岸漁場＋岸畔竹林）
    { type: 'coastal_tree', gx: 26.8, gy: 10.6, scale: 0.96 },
    { type: 'bamboo_grove', gx: 28.4, gy: 11.4, scale: 0.98 },
    { type: 'bamboo_grove', gx: 30.2, gy: 13.0, scale: 0.94 },
    { type: 'betel_trees',  gx: 28.4, gy: 14.8, scale: 0.92 },

    // 7. 沿途草原與林叢（內縮遠離水岸，補齊主線與蕭壠社外圍過渡樹叢）
    { type: 'bamboo_grove', gx: 38.8, gy: 44.2, scale: 0.94 },
    { type: 'betel_trees',  gx: 40.4, gy: 45.6, scale: 0.90 },
    { type: 'bamboo_grove', gx: 48.2, gy: 43.4, scale: 0.92 },
    { type: 'coastal_tree', gx: 52.0, gy: 36.2, scale: 0.92 },
    { type: 'bamboo_grove', gx: 53.4, gy: 33.8, scale: 0.96 },
    { type: 'betel_trees',  gx: 35.6, gy: 41.2, scale: 0.90 },
    { type: 'bamboo_grove', gx: 34.4, gy: 42.4, scale: 0.92 },
    { type: 'coastal_tree', gx: 41.2, gy: 24.4, scale: 0.90 },
    { type: 'betel_trees',  gx: 42.4, gy: 25.6, scale: 0.88 },
    // 蕭壠社外圍西側與南側過渡樹叢
    { type: 'coastal_tree', gx: 28.0, gy: 51.2, scale: 0.90 },
    { type: 'bamboo_grove', gx: 26.8, gy: 53.6, scale: 0.94 },
    { type: 'betel_trees',  gx: 29.8, gy: 55.2, scale: 0.88 },
    { type: 'coastal_tree', gx: 33.2, gy: 56.6, scale: 0.90 },
    { type: 'bamboo_grove', gx: 36.8, gy: 56.8, scale: 0.92 },
    { type: 'betel_trees',  gx: 39.6, gy: 54.4, scale: 0.88 },
    { type: 'coastal_tree', gx: 42.2, gy: 52.4, scale: 0.86 },
    { type: 'bamboo_grove', gx: 44.6, gy: 50.8, scale: 0.90 },
    { type: 'coastal_tree', gx: 38.8, gy: 58.6, scale: 0.84 },
    { type: 'betel_trees',  gx: 31.8, gy: 59.2, scale: 0.86 },
    // 南方草原點景（遠離灣裏溪水面）
    { type: 'betel_trees',  gx: 56.2, gy: 58.2, scale: 0.88 },
    { type: 'bamboo_grove', gx: 58.6, gy: 60.4, scale: 0.92 },
    { type: 'coastal_tree', gx: 54.4, gy: 61.2, scale: 0.86 }
  );

  // Strict Inland Tree Guard: remove any foliage that lands near or inside water (ZERO trees in sea/creek!)
  const treeTypes = new Set(['bamboo_grove', 'betel_trees', 'coastal_tree']);
  for (let i = staticObjects.length - 1; i >= 0; i--) {
    const o = staticObjects[i];
    if (treeTypes.has(o.type)) {
      const wCenter = sampleWaterField(o.gx, o.gy);
      const wMaxAdj = Math.max(
        sampleWaterField(o.gx + 0.7, o.gy),
        sampleWaterField(o.gx - 0.7, o.gy),
        sampleWaterField(o.gx, o.gy + 0.7),
        sampleWaterField(o.gx, o.gy - 0.7)
      );
      if (wCenter >= 0.10 || wMaxAdj >= 0.26) {
        staticObjects.splice(i, 1);
      }
    }
  }

  // Generate hand-drawn riverbank reeds (蘆葦叢) naturally along Wanli Creek sandy shores
  G.reedClusters = [];
  for (let y = 36; y <= 66; y++) {
    for (let x = 34; x <= 68; x++) {
      const wv = sampleWaterField(x + 0.5, y + 0.5);
      if (wv >= 0.28 && wv <= 0.45 && ((x * 13 + y * 7) % 5 === 0)) {
        const jx = (((x * 31 + y * 17) % 100) / 100 - 0.5) * 0.55;
        const jy = (((x * 19 + y * 43) % 100) / 100 - 0.5) * 0.55;
        G.reedClusters.push({
          gx: x + 0.5 + jx,
          gy: y + 0.5 + jy,
          scale: 0.78 + ((x * 7 + y * 11) % 5) * 0.1,
          phase: (x + y) * 0.6
        });
      }
    }
  }

  // Wildlife with unified CharacterAnimator (including prairie deer herd along Madou -> Wanli Creek main line!)
  wildlife.length = 0;
  const rawWildlife = [
    { type: 'deer',  gx: 46.8, gy: 44.4, mainLineDeer: true, dir: 1, wait: 1.4 },
    { type: 'deer',  gx: 48.4, gy: 45.2, mainLineDeer: true, dir: -1, wait: 2.0 },
    { type: 'deer',  gx: 47.6, gy: 33.4, dir: 1, wait: 1.0 },
    { type: 'deer',  gx: 49.4, gy: 31.2, dir: -1, wait: 1.7 },
    { type: 'deer',  gx: 50.8, gy: 37.8, dir: -1, wait: 1.2 },
    { type: 'deer',  gx: 37.2, gy: 54.4, dir: 1, wait: 1.5 },
    { type: 'deer',  gx: 30.8, gy: 54.2, dir: -1, wait: 1.3 },
    { type: 'deer',  gx: 62.6, gy: 61.6, dir: 1, wait: 0.9 },
    { type: 'egret', gx: 28.2, gy: 27.6, dir: -1, wait: 1.9 },
    { type: 'egret', gx: 24.4, gy: 30.2, dir: 1, wait: 1.4 },
    { type: 'egret', gx: 23.0, gy: 12.6, dir: -1, wait: 1.6 },
    { type: 'egret', gx: 55.2, gy: 50.2, dir: 1, wait: 1.5 },
    { type: 'egret', gx: 17.8, gy: 34.4, dir: 1, wait: 2.2 }
  ];
  for (const w of rawWildlife) {
    wildlife.push({
      ...w,
      homeX: w.gx, homeY: w.gy,
      tx: w.gx, ty: w.gy,
      moving: false,
      anim: new CharacterAnimator({
        dir: w.dir,
        stepFreq: ANIM_CONFIG.stepFreqDeer,
        breathFreq: w.type === 'egret' ? 2.6 : 2.1,
        breathAmp: w.type === 'egret' ? 0.016 : 0.026,
        bobAmp: w.type === 'egret' ? 1.2 : 3.2,
        leanAmp: w.type === 'egret' ? 0.04 : 0.07,
        squashAmp: w.type === 'egret' ? 0.018 : 0.038
      })
    });
  }

  // Attach shared CharacterAnimator to EVERY NPC in WORLD.npcs!
  if (G.WORLD && G.WORLD.npcs) {
    for (const npc of G.WORLD.npcs) {
      npc.anim = new CharacterAnimator({
        dir: 1,
        stepFreq: ANIM_CONFIG.stepFreqMada,
        breathFreq: 2.0 + (npc.gx % 3) * 0.18,
        breathAmp: 0.024,
        bobAmp: 2.6,
        leanAmp: 0.09,
        squashAmp: 0.032
      });
    }
  }
}

// Compute visible grid bounds for fast 60fps rendering on 56x56 world!
export function getVisibleGridBounds(pad = 3) {
  const c1 = screenToGrid(0, 0);
  const c2 = screenToGrid(G.viewW, 0);
  const c3 = screenToGrid(0, G.viewH);
  const c4 = screenToGrid(G.viewW, G.viewH);
  return {
    minX: Math.max(0, Math.floor(Math.min(c1.gx, c2.gx, c3.gx, c4.gx)) - pad),
    maxX: Math.min(G.GRID - 1, Math.ceil(Math.max(c1.gx, c2.gx, c3.gx, c4.gx)) + pad),
    minY: Math.max(0, Math.floor(Math.min(c1.gy, c2.gy, c3.gy, c4.gy)) - pad),
    maxY: Math.min(G.GRID - 1, Math.ceil(Math.max(c1.gy, c2.gy, c3.gy, c4.gy)) + pad)
  };
}

// Clip a unit grid cell [x..x+1, y..y+1] to the exact polygon where waterField >= threshold!
export function buildWaterCellPoly(x, y, iso) {
  const tl = G.waterGrid[y][x];
  const tr = G.waterGrid[y][x + 1];
  const br = G.waterGrid[y + 1][x + 1];
  const bl = G.waterGrid[y + 1][x];
  const bTL = tl >= iso, bTR = tr >= iso, bBR = br >= iso, bBL = bl >= iso;
  if (!bTL && !bTR && !bBR && !bBL) return null;
  if (bTL && bTR && bBR && bBL) return [[x, y], [x+1, y], [x+1, y+1], [x, y+1]];

  const interp = (v1, v2) => {
    const d = v2 - v1;
    return Math.abs(d) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (iso - v1) / d));
  };
  const poly = [];
  if (bTL) poly.push([x, y]);
  if (bTL !== bTR) poly.push([x + interp(tl, tr), y]);
  if (bTR) poly.push([x + 1, y]);
  if (bTR !== bBR) poly.push([x + 1, y + interp(tr, br)]);
  if (bBR) poly.push([x + 1, y + 1]);
  if (bBR !== bBL) poly.push([x + interp(bl, br), y + 1]);
  if (bBL) poly.push([x, y + 1]);
  if (bBL !== bTL) poly.push([x, y + interp(tl, bl)]);
  return poly.length >= 3 ? poly : null;
}

export function buildTerrainCache() {
  const hash01 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const isoPolys = {};
  for (const iso of [0.26, 0.50, 0.76, 0.92]) {
    const arr = [];
    for (let y = 0; y < G.GRID; y++) for (let x = 0; x < G.GRID; x++) {
      const poly = buildWaterCellPoly(x, y, iso);
      if (poly) arr.push({ x, y, poly });
    }
    isoPolys[iso] = arr;
  }
  const meadow = [], grass = [], waves = [];
  for (let y = 0; y <= G.GRID; y += 2) for (let x = 0; x <= G.GRID; x += 2) {
    if (G.waterGrid[y][x] <= 0.36) meadow.push([x + 0.5, y + 0.5]);
  }
  for (let y = 0; y < G.GRID; y++) for (let x = 0; x < G.GRID; x++) {
    const wv = G.waterGrid[y][x];
    const h1 = hash01(x, y), h2 = hash01(x + 19, y + 37);
    const gx = x + 0.5 + (h1 - 0.5) * 0.78, gy = y + 0.5 + (h2 - 0.5) * 0.78;
    if (wv >= 0.58 && h1 < 0.24) waves.push({ x, y, gx, gy, h2 });
    else if (wv < 0.22) {
      const nearShore = wv > 0.08;
      const nearHub = Math.hypot(x - 43, y - 37) < 9 || Math.hypot(x - 66.8, y - 57.6) < 9 || Math.hypot(x - 34, y - 50) < 8;
      const density = nearShore ? 0.34 : (nearHub ? 0.28 : 0.16);
      if (h1 < density) grass.push({ x, y, gx, gy, h2, nearShore,
        h3: hash01(x * 7 + 3, y * 11 + 5), h4: hash01(x * 13 + 9, y * 5 + 2) });
    }
  }
  G.terrainCache = { isoPolys, meadow, grass, waves };
}
