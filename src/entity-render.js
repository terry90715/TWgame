import { G, ctx, cam, player, dog, sprites, staticObjects, wildlife, inkSparkles } from './state.js';
import { ANIM_CONFIG } from './animator.js';
import { gridToScreen, getSpriteDims } from './camera.js';
import { getNpcSpriteKey } from './ui-dialogue.js';

export function drawActiveDottedTrail() {
  const z = cam.zoom;
  if (player.path.length > 0) {
    const start = gridToScreen(player.gx, player.gy);
    const end = gridToScreen(player.path[0].gx, player.path[0].gy);
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 27, 24, 0.76)';
    ctx.lineWidth = 1.65 * z;
    ctx.setLineDash([4.5 * z, 6 * z]);
    ctx.lineDashOffset = -G.elapsed * 20 * z;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo((start.x + end.x)/2, (start.y + end.y)/2 - 7*z, end.x, end.y);
    ctx.stroke();
    ctx.restore();
  }
  // Soft pale-ink + vermilion seal concentric ripple (replaces harsh solid red click ring!)
  if (player.tapMarker) {
    const p = gridToScreen(player.tapMarker.gx, player.tapMarker.gy);
    const a = Math.max(0, player.tapMarker.life);
    const prog = 1 - a;
    ctx.save();
    // Outer expanding pale-ink dashed ripple
    ctx.strokeStyle = `rgba(44, 63, 82, ${a * 0.52})`;
    ctx.lineWidth = 1.15 * z;
    ctx.setLineDash([3 * z, 3 * z]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (7 + prog * 13) * z, (3.5 + prog * 6.5) * z, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Inner soft vermilion seal ring + center dot
    ctx.strokeStyle = `rgba(184, 74, 57, ${a * 0.65})`;
    ctx.lineWidth = 1.25 * z;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (4.5 + prog * 6) * z, (2.2 + prog * 3) * z, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(184, 74, 57, ${a * 0.58})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawGroundShadow(gx, gy, rx = 14, ry = 5.5, scale = 1) {
  const p = gridToScreen(gx, gy);
  const z = cam.zoom;
  if (p.x < -50 || p.x > G.viewW + 50 || p.y < -50 || p.y > G.viewH + 50) return;
  ctx.save();
  ctx.fillStyle = 'rgba(46, 40, 32, 0.16)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 1.5 * z, rx * z * scale, ry * z * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawReedClusterAt(rc) {
  const p = gridToScreen(rc.gx, rc.gy);
  const z = cam.zoom;
  if (p.x < -30 || p.x > G.viewW + 30 || p.y < -30 || p.y > G.viewH + 30) return;
  const sc = rc.scale * z;
  const sway = Math.sin(G.elapsed * 1.7 + rc.phase) * 2.2 * sc;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const bx = i * 2.8 * sc;
    const h = (11 + (2 - Math.abs(i)) * 3.5) * sc;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(84, 102, 66, 0.72)' : 'rgba(114, 122, 74, 0.65)';
    ctx.lineWidth = 1.05 * z;
    ctx.beginPath();
    ctx.moveTo(bx, 1 * sc);
    ctx.quadraticCurveTo(bx + sway * 0.5 + i * 1.2 * sc, -h * 0.55, bx + sway + i * 2.1 * sc, -h);
    ctx.stroke();
    // Soft tawny reed plume tip on taller stalks
    if (Math.abs(i) <= 1) {
      ctx.strokeStyle = 'rgba(164, 142, 102, 0.8)';
      ctx.lineWidth = 2.0 * z;
      ctx.beginPath();
      ctx.moveTo(bx + sway * 0.85 + i * 1.7 * sc, -h * 0.82);
      ctx.lineTo(bx + sway + i * 2.2 * sc, -h * 1.04);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawSpriteAt(spriteKey, gx, gy, scale = 1, scaleXMult = 1, yOffsetPx = 0, scaleYMult = 1, tiltRad = 0, alpha = 1, pose = null) {
  const dims = getSpriteDims(spriteKey, scale);
  const img = sprites[spriteKey];
  if (!dims || !img) return;

  const p = gridToScreen(gx, gy);
  const w = dims.w * cam.zoom;
  const h = dims.h * cam.zoom;
  if (p.x + w < -60 || p.x - w > G.viewW + 60 || p.y + h < -60 || p.y - h > G.viewH + 60) return;

  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  // Strictly foot-anchored transform: origin at exact ground foot (p.x, p.y)!
  ctx.translate(p.x, p.y + yOffsetPx * cam.zoom);
  if (tiltRad) ctx.rotate(tiltRad);
  if (scaleXMult !== 1 || scaleYMult !== 1) ctx.scale(scaleXMult, scaleYMult);
  const info = G.MANIFEST && G.MANIFEST.sprites[spriteKey];
  if (info && info.frames > 1 && info.frameW && info.frameH) {
    const fIdx = (pose && Number.isFinite(pose.frameIdx)) ? (pose.frameIdx % info.frames) : 0;
    ctx.drawImage(img, fIdx * info.frameW, 0, info.frameW, info.frameH, -w * dims.ax, -h * dims.ay, w, h);
  } else if (!pose) {
    ctx.drawImage(img, -w * dims.ax, -h * dims.ay, w, h);
  } else if (pose.deer) {
    // Deer: vertical slices — head/neck columns lift while walking and dip to
    // graze at rest, tail flicks, body ripples with the gait. No grazing glide.
    const z = cam.zoom;
    const COLS = 14;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < COLS; i++) {
      const t = i / COLS, tMid = (i + 0.5) / COLS;
      const headW = 1 - smooth(0.06, 0.46, tMid);          // head is at sprite left
      const tailW = smooth(0.8, 1.0, tMid);
      let dy = -(pose.headLift || 0) * Math.pow(headW, 1.3) * z;
      dy += Math.sin((pose.clock || 0) * 6.8 + tMid * 2.0) * 1.6 * tailW * pose.idleWeight * z; // tail/ear flick
      dy += Math.sin((pose.warpPhase || 0) + tMid * 4.4) * 0.9 * pose.warpAmp * z;               // gait body ripple
      dy += Math.sin((pose.clock || 0) * 1.3 + tMid * 1.5) * 0.5 * pose.idleWeight * z;           // breathing sway
      const srcX = t * iw, srcW = iw / COLS;
      const dstX = -w * dims.ax + t * w, dstW = w / COLS;
      ctx.drawImage(img, srcX, 0, srcW + 1, ih, dstX, -h * dims.ay + dy, dstW + 1.2, h);
    }
  } else if (pose.foliageSway) {
    // Gentle coastal breeze canopy sway: root band stays locked (0px), canopy sways smoothly
    const z = cam.zoom;
    const BANDS = 6;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const wind = Math.sin((G.elapsed || 0) * 1.55 + pose.windPhase) * 2.4 * z
               + Math.sin((G.elapsed || 0) * 2.9 + pose.windPhase * 1.7) * 0.65 * z;
    for (let i = 0; i < BANDS; i++) {
      const t = i / BANDS;
      const tMid = (i + 0.5) / BANDS;
      const off = wind * Math.pow(1 - tMid, 1.85);
      const srcY = t * ih, srcH = ih / BANDS;
      const dstY = -h * dims.ay + t * h, dstH = h / BANDS;
      ctx.drawImage(img, 0, srcY, iw, srcH + 1, -w * dims.ax + off, dstY, w, dstH + 1.2);
    }
  } else {
    // Procedural slice-warp: horizontal bands get phase-shifted offsets so the
    // body twists while walking, the hem flutters, the chest breathes and the
    // head sways — the sprite deforms instead of sliding as a rigid card.
    const z = cam.zoom;
    const BANDS = 12;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const gait = Math.sin(pose.warpPhase || 0);
    for (let i = 0; i < BANDS; i++) {
      const t = i / BANDS;              // 0 = head, 1 = feet
      const tMid = (i + 0.5) / BANDS;
      const upper = Math.pow(1 - tMid, 1.4);       // head/shoulders sway most
      const lower = Math.pow(tMid, 3);             // feet/hem counter-swing
      let off = 0;
      // Walking body twist: shoulders vs hips counter-rotate, hem lags behind
      off += Math.sin((pose.warpPhase || 0) + tMid * 3.1) * 1.1 * pose.warpAmp * (0.3 + 0.7 * upper) * z;
      off += gait * -0.8 * pose.warpAmp * lower * z;
      // Idle: slow sway + occasional head-turn feel (upper bands only)
      off += Math.sin((pose.clock || 0) * 1.45 + tMid * 1.9) * 0.55 * pose.idleWeight * upper * z;
      off += Math.sin((pose.clock || 0) * 0.53) * Math.max(0, Math.sin((pose.clock || 0) * 0.21)) * 0.7 * pose.idleWeight * Math.pow(1 - tMid, 3) * z;
      // Wave/beckon: head-and-arm band rocks (elder greeting, youth bowl sway)
      off += Math.sin((pose.clock || 0) * ANIM_CONFIG.waveFreqNpc + tMid * 1.2) * 1.1 * (pose.waveBlend || 0) * upper * z;
      // Raft: gentle whole-body roll lag
      off += Math.sin((pose.clock || 0) * 1.75 + tMid * 1.4) * 0.5 * (pose.raftBlend || 0) * upper * z;
      // Chest breathing: width swell centred on the torso band
      const chest = Math.exp(-Math.pow(tMid - 0.34, 2) / 0.018);
      const bandScaleX = 1 + Math.sin(pose.breathPhase || 0) * 0.016 * chest * pose.idleWeight
                           + Math.abs(gait) * 0.008 * chest * pose.warpAmp;
      const srcY = t * ih, srcH = ih / BANDS;
      const dstY = -h * dims.ay + t * h, dstH = h / BANDS;
      ctx.drawImage(img, 0, srcY, iw, srcH + 1,
        -w * dims.ax * bandScaleX + off, dstY, w * bandScaleX, dstH + 1.2);
    }
  }
  ctx.restore();
}

const SWAY_TYPES = new Set(['bamboo_grove', 'betel_trees', 'coastal_tree']);

export function drawYSortedEntities() {
  const list = [];
  const footY = (gx, gy) => gridToScreen(gx, gy).y;

  // 1. Static Buildings & Coastal-Breeze Swaying Trees/Bamboo (strict foot Y)
  for (const obj of staticObjects) {
    const foliagePose = SWAY_TYPES.has(obj.type) ? { foliageSway: true, windPhase: obj.gx * 0.42 + obj.gy * 0.31 } : null;
    list.push({ y: footY(obj.gx, obj.gy), draw: () => drawSpriteAt(obj.type, obj.gx, obj.gy, obj.scale || 1, 1, 0, 1, 0, 1, foliagePose) });
  }

  // 2. Riverbank Reeds along Curved Wanli Creek (strict foot Y)
  for (const rc of G.reedClusters) {
    list.push({ y: footY(rc.gx, rc.gy), draw: () => drawReedClusterAt(rc) });
  }

  // 3. Wildlife driven by shared CharacterAnimator
  for (const w of wildlife) {
    const pose = w.anim ? w.anim.pose : { scaleX: w.dir < 0 ? -1 : 1, scaleY: 1, yOffsetPx: 0, tiltRad: 0 };
    list.push({
      y: footY(w.gx, w.gy),
      draw: () => {
        if (w.type === 'deer') drawGroundShadow(w.gx, w.gy, 15, 5, 1 + pose.yOffsetPx * 0.014);
        drawSpriteAt(w.type, w.gx, w.gy, 1.0, pose.scaleX, pose.yOffsetPx, pose.scaleY, pose.tiltRad, 1, pose);
      }
    });
  }

  // 4. All NPCs driven by shared CharacterAnimator (5 living Flow idle sheets + procedural fallback!)
  for (const npc of G.WORLD.npcs) {
    const pose = npc.anim ? npc.anim.pose : { scaleX: 1, scaleY: 1, yOffsetPx: 0, tiltRad: 0 };
    list.push({
      y: footY(npc.gx, npc.gy),
      draw: () => {
        drawGroundShadow(npc.gx, npc.gy, 12, 4.5, 1 + pose.yOffsetPx * 0.014);
        const baseKey = getNpcSpriteKey(npc);
        const animKey = `${baseKey}_anim`;
        const useAnim = !!(sprites[animKey] && G.MANIFEST && G.MANIFEST.sprites[animKey] && G.MANIFEST.sprites[animKey].frames > 1);
        const spKey = useAnim ? animKey : baseKey;
        const nY = useAnim ? (pose.waveBlend > 0.05 ? pose.yOffsetPx * 0.45 : 0) : pose.yOffsetPx;
        const nSy = useAnim ? 1 : pose.scaleY;
        const nTilt = useAnim ? (pose.waveBlend > 0.05 ? pose.tiltRad * 0.45 : 0) : pose.tiltRad;
        drawSpriteAt(spKey, npc.gx, npc.gy, 1.0, pose.scaleX, nY, nSy, nTilt, 1, pose);
      }
    });
  }

  // 5. Companion Black Dog (real 10-frame Flow trot sheet while moving + 8-frame Flow sit-wag idle!)
  if (!player.inWater) {
    const dp = dog.anim.pose;
    const useTrotSheet = dp.moveBlend > 0.22 && sprites.dog_trot;
    const useSitSheet = !useTrotSheet && sprites.dog_sit_anim;
    const dogKey = useTrotSheet ? 'dog_trot' : (useSitSheet ? 'dog_sit_anim' : 'dog');
    const dogInfo = G.MANIFEST && G.MANIFEST.sprites[dogKey];
    const dogScaleX = (dogInfo && dogInfo.facing === 'left') ? -dp.scaleX : dp.scaleX;
    const dogYOff = useTrotSheet ? dp.yOffsetPx * 0.2 : (useSitSheet ? dp.yOffsetPx : dp.yOffsetPx);
    const dogScaleY = (useTrotSheet || useSitSheet) ? 1 : dp.scaleY;
    const dogTilt = useTrotSheet ? dp.tiltRad * 0.28 : (useSitSheet ? dp.tiltRad * 0.65 : dp.tiltRad);
    list.push({
      y: footY(dog.gx, dog.gy),
      draw: () => {
        drawGroundShadow(dog.gx, dog.gy, useTrotSheet ? 12 : 10, 3.8, 1 + dogYOff * 0.016);
        drawSpriteAt(dogKey, dog.gx, dog.gy, 1.0, dogScaleX, dogYOff, dogScaleY, dogTilt, 1, dp);
      }
    });
  } else if (player.dogLeap > 0.05) {
    // Dog bow-leap gets its OWN strict foot-Y sorted entry so it respects every riverside reed/tree!
    const t = 1 - player.dogLeap;
    const gx = player.dogLeapGx + (player.gx - player.dogLeapGx) * t;
    const gy = player.dogLeapGy + (player.gy - player.dogLeapGy) * t;
    const arcY = -Math.sin(player.dogLeap * Math.PI) * 9;
    list.push({
      y: footY(gx, gy) + 0.5,
      draw: () => drawSpriteAt('dog_run_2', gx, gy, 0.9, player.dir, arcY, 1, -0.15 * player.dir, player.dogLeap)
    });
  }

  // 6. Protagonist Mada (real 15-frame Flow 2-step walk + 12-frame Flow rowing bamboo raft!)
  list.push({
    y: footY(player.gx, player.gy) + 0.4,
    draw: () => {
      const mp = player.anim.pose;
      const transFade = player.raftTransition > 0 ? (0.58 + 0.42 * (1 - player.raftTransition)) : 1;
      if (player.inWater) {
        const useRaftSheet = !!sprites.mada_raft_anim;
        const raftKey = useRaftSheet ? 'mada_raft_anim' : 'mada_raft';
        const raftBob = (useRaftSheet ? mp.yOffsetPx * 0.45 : mp.yOffsetPx) - player.raftTransition * 3.0;
        const raftSy = useRaftSheet ? 1 : mp.scaleY;
        const raftTilt = useRaftSheet ? mp.tiltRad * 0.45 : mp.tiltRad;
        drawSpriteAt(raftKey, player.gx, player.gy, 1.0, -mp.scaleX, raftBob, raftSy, raftTilt, transFade, mp);
      } else {
        drawGroundShadow(player.gx, player.gy, 13, 4.8, 1 + mp.yOffsetPx * 0.014);
        const useWalkSheet = mp.moveBlend > 0.16 && sprites.mada_walk_anim;
        const poseKey = useWalkSheet ? 'mada_walk_anim' : 'hunter';
        const mY = useWalkSheet ? mp.yOffsetPx * 0.12 : mp.yOffsetPx;
        const mSy = useWalkSheet ? 1 : mp.scaleY;
        const mTilt = useWalkSheet ? mp.tiltRad * 0.2 : mp.tiltRad;
        drawSpriteAt(poseKey, player.gx, player.gy, 1.0, mp.scaleX, mY, mSy, mTilt, transFade, mp);
      }
    }
  });

  list.sort((a, b) => a.y - b.y);
  for (const item of list) item.draw();
}

export function drawInkSparkles() {
  const z = cam.zoom;
  for (const sp of inkSparkles) {
    const p = gridToScreen(sp.gx, sp.gy);
    ctx.save();
    ctx.translate(p.x, p.y + sp.yOff * z);
    ctx.rotate(sp.angle);
    ctx.strokeStyle = `rgba(184, 74, 57, ${sp.life})`;
    ctx.lineWidth = 1.6 * z;
    ctx.beginPath();
    ctx.moveTo(-4*z, 0); ctx.lineTo(4*z, 0);
    ctx.moveTo(0, -4*z); ctx.lineTo(0, 4*z);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawSouthwestMistyShips() {
  const ships = G.WORLD.easterEggs.mistyShips;
  const gx = G.state.phase >= 2 ? ships.phase2Gx : ships.gx;
  const gy = G.state.phase >= 2 ? ships.phase2Gy : ships.gy;
  const p = gridToScreen(gx, gy);
  const z = cam.zoom;
  if (p.x < -160 || p.x > G.viewW + 160 || p.y < -160 || p.y > G.viewH + 160) return;

  ctx.save();
  // Soft multi-layered distant ocean fog so far-west ships dissolve gently into horizon mist
  const mist = ctx.createRadialGradient(p.x, p.y, 10*z, p.x, p.y, 128*z);
  mist.addColorStop(0, 'rgba(244, 239, 226, 0.86)');
  mist.addColorStop(0.55, 'rgba(232, 234, 226, 0.52)');
  mist.addColorStop(1, 'rgba(244, 239, 226, 0)');
  ctx.fillStyle = mist;
  ctx.beginPath(); ctx.arc(p.x, p.y, 128*z, 0, Math.PI*2); ctx.fill();

  const bob = Math.sin(G.elapsed * 1.1) * 1.6 * z;
  for (const [ox, oy, sc] of [[0, 0, 0.92], [-28*z, 12*z, 0.64]]) {
    ctx.save();
    ctx.translate(p.x + ox, p.y + oy + bob);
    ctx.scale(sc * z, sc * z);
    ctx.strokeStyle = G.state.phase >= 2 ? 'rgba(30, 27, 24, 0.40)' : 'rgba(30, 27, 24, 0.22)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-14, 2); ctx.lineTo(-10, 7); ctx.lineTo(11, 7); ctx.lineTo(15, 0); ctx.closePath(); ctx.stroke();
    for (const [mx, mh] of [[-7, 16], [0, 22], [7, 15]]) {
      ctx.beginPath();
      ctx.moveTo(mx, 2); ctx.lineTo(mx, -mh);
      ctx.moveTo(mx - 4, -mh + 4); ctx.quadraticCurveTo(mx + 2, -mh + 8, mx - 4, -mh + 12);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
