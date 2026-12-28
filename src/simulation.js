import { G, TW, TH, cam, player, dog, introCue, wildlife, waterRipples, dustPuffs, inkSparkles, RACE_START, RACE_END, saveState } from './state.js';
import { gridToScreen, centerCameraOn } from './camera.js';
import { sampleWaterField } from './world-map.js';
import { resolveCharacterCollisions, resolveBuildingCollision, resolveVegetationCollision } from './collisions.js';
import { getSialongRivalNpc, finishDouzouRace } from './douzou.js';
import { showToast, hideToast, unlockLandmark, updateQuestPill, openGlossaryNote, openNpcDialogue, getNpcSpriteKey } from './ui-dialogue.js';
import { emitAudioEvent, updateAudioEnvironment } from './audio-hooks.js';

const MAX_PARTICLES = 48;
function pushCapped(arr, item) {
  arr.push(item);
  if (arr.length > MAX_PARTICLES) arr.splice(0, arr.length - MAX_PARTICLES);
}

// ============================================================
// UPDATE LOOP (Unified CharacterAnimator + Spring Dog + 30s Intro + Main-Line Rewards)
// ============================================================
export const locState = { id: null, candidateId: null, candidateTime: 0, text: '' };
export function update(dt) {
  G.elapsed += dt;
  G.tracingAlpha += ((G.tracingMode ? 1 : 0) - G.tracingAlpha) * Math.min(1, dt * 7);
  cam.zoom += (cam.targetZoom - cam.zoom) * (1 - Math.exp(-dt * 2.6));
  cam.safeOffsetY += (cam.targetSafeOffsetY - cam.safeOffsetY) * (1 - Math.exp(-dt * 4));

  // Decision A3 / Q3: After panning, let Mada start walking and recapture smoothly once Mada moves outside center ±25% W / ±22% H
  if (cam.manualPan && player.moving && G.raceState === 'idle' && !G.activeNpc) {
    const pp = gridToScreen(player.gx, player.gy);
    const outHalfX = Math.abs(pp.x - G.viewW * 0.5) > G.viewW * 0.25;
    const outHalfY = Math.abs(pp.y - G.viewH * 0.46) > G.viewH * 0.22;
    if (outHalfX || outHalfY) cam.manualPan = false;
  }
  if (!cam.manualPan) {
    if (G.raceState !== 'idle') {
      centerCameraOn((RACE_START.gx + RACE_END.gx) * 0.5, (RACE_START.gy + RACE_END.gy) * 0.5, false);
    } else if (G.activeNpc) {
      centerCameraOn((player.gx + G.activeNpc.gx) * 0.5, (player.gy + G.activeNpc.gy) * 0.5, false);
    } else if (!player.hasMoved && introCue.active) {
      centerCameraOn(44.6, 39.4, false);
    } else {
      centerCameraOn(player.gx, player.gy, false);
    }
  }
  {
    const k = 1 - Math.exp(-dt * 2.6);
    let cdx = (cam.targetX - cam.x) * k;
    let cdy = (cam.targetY - cam.y) * k;
    const cStep = Math.hypot(cdx, cdy), cMax = 240 * dt;
    if (cStep > cMax) { cdx *= cMax / cStep; cdy *= cMax / cStep; }
    cam.x += cdx; cam.y += cdy;
    cam.vx = 0; cam.vy = 0;
  }

  if (player.raftTransition > 0) player.raftTransition = Math.max(0, player.raftTransition - dt * 3.4);
  if (player.dogLeap > 0) player.dogLeap = Math.max(0, player.dogLeap - dt * 1.8);
  if (G.raceBurst > 0) G.raceBurst = Math.max(0, G.raceBurst - dt * 4.5);
  if (dog.emotionTimer > 0) {
    dog.emotionTimer = Math.max(0, dog.emotionTimer - dt);
    if (dog.emotionTimer <= 0) dog.emotion = 'normal';
  }

  // Real On-Canvas Douzou Race Physics
  if (G.raceState === 'running' || G.raceState === 'ready' || G.raceState === 'finished') {
    const rival = getSialongRivalNpc();
    if (G.raceState === 'running') {
      G.raceRivalProg = Math.min(100, G.raceRivalProg + dt * 14.2);
      G.raceRivalPhase += dt * 13.6;
      document.getElementById('race-rival').style.width = G.raceRivalProg.toFixed(0) + '%';
      if (Math.random() < dt * 7 && rival) {
        pushCapped(dustPuffs, { gx: rival.gx - 0.25, gy: rival.gy + 0.1, r: 2.3, life: 0.6 });
      }
      if (G.raceRivalProg >= 100) finishDouzouRace(false);
    }
    G.racePlayerSmooth += (G.racePlayerProg - G.racePlayerSmooth) * Math.min(1, dt * 14);
    const tp = G.racePlayerSmooth / 100;
    const tr = G.raceRivalProg / 100;
    player.gx = RACE_START.gx + (RACE_END.gx - RACE_START.gx) * tp;
    player.gy = RACE_START.gy + (RACE_END.gy - RACE_START.gy) * tp;
    player.dir = 1;
    player.moving = (G.raceState === 'running');
    if (G.raceState === 'running') {
      player.walkFrameIdx = Math.floor(player.anim.walkPhase / 1.45) % 4;
    }
    const td = Math.min(1.04, Math.max(tp, tr * 0.92) + (G.raceState === 'running' ? 0.06 : 0));
    dog.gx = RACE_START.gx - 0.3 + (RACE_END.gx - RACE_START.gx) * td;
    dog.gy = RACE_START.gy + 0.95 + (RACE_END.gy - RACE_START.gy) * td;
    dog.dir = 1;
    dog.moving = (G.raceState === 'running');
    dog.sitting = (G.raceState === 'finished');
    if (rival) {
      rival.gx = RACE_START.gx + 0.1 + (RACE_END.gx - RACE_START.gx) * tr;
      rival.gy = RACE_START.gy - 1.15 + (RACE_END.gy - RACE_START.gy) * tr;
    }
  } else if (player.path.length > 0) {
    const target = player.path[0];
    const dx = target.gx - player.gx;
    const dy = target.gy - player.gy;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.09) {
      player.gx = target.gx;
      player.gy = target.gy;
      player.path.shift();
      player.moving = false;
      // Q4: Open pending NPC dialogue ONLY after Mada arrives smoothly beside the NPC!
      if (player.path.length === 0 && G.pendingNpcDialogue) {
        const npcToOpen = G.pendingNpcDialogue;
        G.pendingNpcDialogue = null;
        const sdx = (npcToOpen.gx - player.gx) - (npcToOpen.gy - player.gy);
        if (Math.abs(sdx) > 0.05) player.dir = sdx >= 0 ? 1 : -1;
        openNpcDialogue(npcToOpen);
      } else if (G.activeNpc) {
        const sdx = (G.activeNpc.gx - player.gx) - (G.activeNpc.gy - player.gy);
        if (Math.abs(sdx) > 0.05) player.dir = sdx >= 0 ? 1 : -1;
      }
    } else {
      player.moving = true;
      const spd = player.inWater ? player.speed * 1.15 : player.speed;
      const step = Math.min(dist, spd * dt);
      const nextGx = player.gx + (dx / dist) * step;
      const nextGy = player.gy + (dy / dist) * step;

      // Decision A2 / Q6: Before stepping into Wanli Creek from western bank on main quest, trigger 1-page Wanli Hunter card ONCE!
      const onMainQuest = G.state.acceptedQuests.includes('quest_gourd_msg') && !G.state.completedQuests.includes('quest_gourd_msg');
      if (onMainQuest && !G.state.ferryBriefed && !player.inWater && !G.activeNpc && !G.tracingMode) {
        const nextW = sampleWaterField(nextGx, nextGy);
        if (nextW >= 0.48 && nextGx > 36 && nextGy > 42 && (nextGx + nextGy) < 105) {
          const hunter = G.WORLD && G.WORLD.npcs.find(n => n.id === 'npc_ferry_hunter');
          if (hunter) {
            G.state.ferryBriefed = true;
            saveState();
            player.path = [];
            player.moving = false;
            G.pendingNpcDialogue = null;
            openNpcDialogue(hunter, { briefingMode: true });
          }
        }
      }

      if (player.path.length > 0) {
        player.gx = nextGx;
        player.gy = nextGy;
        const screenDx = (dx - dy) * (TW / 2);
        const screenDy = (dx + dy) * (TH / 2);
        if (Math.abs(screenDx) > 0.2) player.dir = screenDx >= 0 ? 1 : -1;
        if (Math.hypot(screenDx, screenDy) > 0.1) player.moveAngle = Math.atan2(screenDy, screenDx);
        player.walkFrameIdx = Math.floor(player.anim.walkPhase / 1.45) % 4;
        player.idleTimer = 0;
        player.idlePose = 'normal';
      }
    }
  } else {
    player.moving = false;
    player.idleTimer += dt;
    if (!player.inWater && player.idleTimer > 3.8) {
      player.idlePoseTimer -= dt;
      if (player.idlePoseTimer <= 0) {
        player.idlePose = (player.idlePose === 'normal') ? 'pet_dog' : 'normal';
        player.idlePoseTimer = player.idlePose === 'normal' ? 3.2 : 2.8;
        if (player.idlePose === 'pet_dog') {
          dog.emotion = 'happy';
          dog.emotionTimer = 2.6;
          spawnInkSparkles(player.gx, player.gy);
          emitAudioEvent('vo_dog_bark', { reason: 'idle_pet' });
        }
      }
    } else if (player.inWater) {
      player.idlePose = 'normal';
    }
  }

  // Update Mada via Shared CharacterAnimator (15-frame Flow 2-step walk + 12-frame Flow rowing bamboo raft!)
  const madaState = player.inWater ? 'raft' : (player.moving ? 'move' : 'idle');
  const madaSheetInfo = player.inWater
    ? (G.MANIFEST && G.MANIFEST.sprites.mada_raft_anim)
    : (player.moving ? (G.MANIFEST && G.MANIFEST.sprites.mada_walk_anim) : null);
  const madaSheetSpeed = player.inWater
    ? (player.moving ? 1.15 : 0.5)
    : (G.raceState === 'running' ? (1.2 + G.raceBurst * 0.5) : 1.0);
  player.anim.update(dt, {
    state: madaState,
    dir: player.dir,
    burst: G.raceState === 'running' ? G.raceBurst : 0,
    sheetInfo: madaSheetInfo,
    sheetSpeed: madaSheetSpeed,
    onFootstep: () => {
      if (!player.inWater) {
        pushCapped(dustPuffs, { gx: player.gx - 0.12 * player.dir, gy: player.gy + 0.06, r: 2.1, life: 0.62 });
        emitAudioEvent('sfx_mada_step');
      }
    }
  });

  // Exact Water/Land Detection synchronized 100% with Marching Squares Shoreline (STRICT once-per-crossing!)
  if (G.raceState === 'idle') {
    const wVal = sampleWaterField(player.gx, player.gy);
    updateAudioEnvironment(wVal * 1.4, player.inWater);
    const nextInWater = player.inWater ? (wVal > 0.45) : (wVal >= 0.51);
    if (nextInWater !== player.inWater) {
      player.inWater = nextInWater;
      player.raftTransition = 1.0;
      if (nextInWater) {
        player.dogLeap = 1.0;
        player.dogLeapGx = dog.gx;
        player.dogLeapGy = dog.gy;
        emitAudioEvent('sfx_raft_splash');
        emitAudioEvent('vo_dog_bark', { reason: 'raft_leap' });
        pushCapped(waterRipples, { type: 'splash', gx: player.gx, gy: player.gy, r: 7, maxR: 34, life: 1.0, angle: player.moveAngle });
        pushCapped(waterRipples, { type: 'splash', gx: player.gx, gy: player.gy, r: 2, maxR: 22, life: 0.85, angle: player.moveAngle });
        if (!G.tracingMode) {
          showToast('踏上台灣淺海竹筏，黑土狗跳上船頭同行', null, 'normal');
        }
      } else {
        hideToast('normal');
        pushCapped(dustPuffs, { gx: player.gx, gy: player.gy, r: 2.8, life: 0.68 });
        dog.gx = player.gx - 1.25 * player.dir;
        dog.gy = player.gy + 0.85;
        dog.vx = 0; dog.vy = 0;
      }
    }
    if (player.inWater && player.moving && Math.random() < dt * 10.5) {
      pushCapped(waterRipples, {
        type: 'wake',
        gx: player.gx,
        gy: player.gy,
        r: 4.5,
        life: 1.0,
        angle: player.moveAngle
      });
    }
  }

  // Companion Black Dog: First-30s Lead-and-Wait Cue OR Smooth Damped Spring Follow!
  if (G.raceState === 'idle') {
    if (!player.inWater) {
      if (introCue.active && !player.hasMoved && G.state.acceptedQuests.length === 0 && G.state.completedQuests.length === 0) {
        introCue.timer += dt;
        if (introCue.phase === 'trot_out') {
          const ddx = introCue.targetGx - dog.gx;
          const ddy = introCue.targetGy - dog.gy;
          const ddist = Math.hypot(ddx, ddy);
          if (ddist > 0.22) {
            const spd = 4.6;
            dog.gx += (ddx / ddist) * Math.min(ddist, spd * dt);
            dog.gy += (ddy / ddist) * Math.min(ddist, spd * dt);
            const sdx = ddx - ddy;
            if (Math.abs(sdx) > 0.01) dog.dir = sdx >= 0 ? 1 : -1;
            dog.moving = true;
            dog.sitting = false;
          } else {
            introCue.phase = 'wait_turn';
            dog.moving = false;
            dog.dir = -1;
            dog.sitting = true;
            dog.emotion = 'curious';
            dog.emotionTimer = 2.4;
            spawnInkSparkles(dog.gx, dog.gy);
            emitAudioEvent('vo_dog_bark', { reason: 'intro_turn' });
          }
        } else {
          dog.moving = false;
          dog.dir = -1;
          dog.sitting = true;
        }
      } else {
        const desiredGx = player.idlePose === 'pet_dog' ? player.gx + 0.9 * player.dir : player.gx - 1.05 * player.dir;
        const desiredGy = player.idlePose === 'pet_dog' ? player.gy + 0.35 : player.gy + 0.7;
        const ddx = desiredGx - dog.gx;
        const ddy = desiredGy - dog.gy;
        const ddist = Math.hypot(ddx, ddy);
        if (ddist > 0.14) {
          const spd = Math.min(8.8, ddist * 4.2);
          const tvx = (ddx / ddist) * spd, tvy = (ddy / ddist) * spd;
          const k = 1 - Math.exp(-dt * 6.0);
          dog.vx += (tvx - dog.vx) * k;
          dog.vy += (tvy - dog.vy) * k;
          const vmag = Math.hypot(dog.vx, dog.vy);
          dog.gx += dog.vx * dt;
          dog.gy += dog.vy * dt;
          const sdx = dog.vx - dog.vy;
          if (Math.abs(sdx) > 0.08) dog.dir = sdx >= 0 ? 1 : -1;
          dog.moving = vmag > 0.45;
          dog.sitting = false;
        } else {
          dog.vx *= Math.exp(-dt * 14);
          dog.vy *= Math.exp(-dt * 14);
          dog.moving = false;
          dog.sitting = (!player.moving && player.idleTimer > 1.2) || player.idlePose === 'pet_dog';
        }
      }
    } else {
      dog.gx = player.gx;
      dog.gy = player.gy;
      dog.vx = 0; dog.vy = 0;
      dog.moving = false;
      dog.sitting = true;
    }
  }
  // Update Black Dog via Shared CharacterAnimator (10-frame Flow trot sheet + 8-frame Flow sit-wag idle!)
  const dogSheetInfo = !player.inWater
    ? (dog.moving ? (G.MANIFEST && G.MANIFEST.sprites.dog_trot) : (G.MANIFEST && G.MANIFEST.sprites.dog_sit_anim))
    : null;
  dog.anim.update(dt, {
    state: player.inWater ? 'raft' : (dog.moving ? 'move' : 'idle'),
    dir: dog.dir,
    emotion: dog.emotion,
    sheetInfo: dogSheetInfo,
    onFootstep: () => {
      if (!player.inWater && Math.random() < 0.55) {
        pushCapped(dustPuffs, { gx: dog.gx, gy: dog.gy + 0.04, r: 1.5, life: 0.48 });
      }
    }
  });

  // Enforce character collision separation (zero NPC/Mada/Dog overlap!)
  resolveCharacterCollisions(dt);
  if (!player.inWater && G.raceState === 'idle') { resolveBuildingCollision(player); resolveBuildingCollision(dog); resolveVegetationCollision(player); resolveVegetationCollision(dog); }

  // Update EVERY NPC via Shared CharacterAnimator (5 living Flow idle sheets + Elder beckon!)
  if (G.WORLD && G.WORLD.npcs) {
    for (const npc of G.WORLD.npcs) {
      if (!npc.anim) continue;
      let nState = 'idle';
      let nDir = 1;
      if (npc.id === 'npc_sialong_rival' && G.raceState === 'running') {
        nState = 'move';
        nDir = 1;
      } else if (npc.id === 'npc_elder' && !G.state.acceptedQuests.includes('quest_gourd_msg') && !G.state.completedQuests.includes('quest_gourd_msg')) {
        nState = 'wave'; // Soft beckoning nod & sway during first-30s onboarding!
      } else if (npc.id === 'npc_bakaloan_ally' && G.state.acceptedQuests.includes('quest_gourd_msg') && !G.state.completedQuests.includes('quest_gourd_msg') && Math.hypot(player.gx - npc.gx, player.gy - npc.gy) < 11) {
        nState = 'wave'; // Welcomes Mada arriving across Wanli Creek!
      }
      const npcAnimKey = `${getNpcSpriteKey(npc)}_anim`;
      const npcSheetInfo = (G.MANIFEST && G.MANIFEST.sprites[npcAnimKey]) || null;
      npc.anim.update(dt, { state: nState, dir: nDir, sheetInfo: npcSheetInfo });
    }
  }

  // Update Wildlife Wandering + Shared CharacterAnimator
  for (const w of wildlife) {
    if (w.wait > 0) {
      w.wait -= dt;
      w.moving = false;
      if (w.wait <= 0) {
        w.tx = w.homeX + (Math.random() - 0.5) * 3.4;
        w.ty = w.homeY + (Math.random() - 0.5) * 3.4;
      }
    } else {
      const dx = w.tx - w.gx, dy = w.ty - w.gy;
      const d = Math.hypot(dx, dy);
      if (d < 0.09) {
        w.wait = w.type === 'deer' ? 2.2 + Math.random() * 2.6 : 2.0 + Math.random() * 2.8;
        w.moving = false;
      } else {
        const spd = w.type === 'egret' ? 0.36 : 1.35;
        w.gx += (dx / d) * spd * dt;
        w.gy += (dy / d) * spd * dt;
        w.moving = true;
        if (Math.abs(dx - dy) > 0.01) w.dir = (dx - dy) >= 0 ? 1 : -1;
      }
    }
    if (w.anim) {
      w.anim.update(dt, { state: w.moving ? 'move' : 'idle', dir: w.dir });
      if (w.type === 'deer') {
        // Graze only when stopped: head lifts while walking, dips to nibble at rest.
        w.grazeBlend = (w.grazeBlend ?? 1) + ((w.moving ? 0 : 1) - (w.grazeBlend ?? 1)) * (1 - Math.exp(-dt / 0.45));
        const pose = w.anim.pose;
        pose.deer = true;
        pose.headLift = pose.moveBlend * 17.0 - w.grazeBlend * (1.2 + Math.sin(pose.clock * 2.3) * 1.9);
      }
    }
  }

  // Particles
  if (player.tapMarker) {
    player.tapMarker.life -= dt * 0.82;
    if (player.tapMarker.life <= 0) player.tapMarker = null;
  }
  for (let i = waterRipples.length - 1; i >= 0; i--) {
    const rp = waterRipples[i];
    rp.life -= dt * (rp.type === 'splash' ? 1.35 : 0.88);
    rp.r += dt * (rp.type === 'splash' ? 28 : 20);
    if (rp.life <= 0) waterRipples.splice(i, 1);
  }
  for (let i = dustPuffs.length - 1; i >= 0; i--) {
    dustPuffs[i].life -= dt * 1.25;
    dustPuffs[i].r += dt * 6.5;
    if (dustPuffs[i].life <= 0) dustPuffs.splice(i, 1);
  }
  for (let i = inkSparkles.length - 1; i >= 0; i--) {
    inkSparkles[i].life -= dt * 0.65;
    inkSparkles[i].yOff -= dt * 14;
    if (inkSparkles[i].life <= 0) inkSparkles.splice(i, 1);
  }

  // Proximity, Main-Line 20-30s Micro-Feedbacks & Location HUD
  if (G.WORLD) {
    let nearestLm = null, minD = 999;
    for (const lm of G.WORLD.landmarks) {
      const d = Math.hypot(player.gx - lm.gx, player.gy - lm.gy);
      if (d < minD) { minD = d; nearestLm = lm; }
      if (player.hasMoved && d <= lm.radius) unlockLandmark(lm.id, true);
    }

    // Main-line micro-feedback #1 (Q5): meadow Sika deer herd alert hop + sparkles + clickable high-priority Toast (non-blocking!)
    const onMainQuest = G.state.acceptedQuests.includes('quest_gourd_msg') && !G.state.completedQuests.includes('quest_gourd_msg');
    if (onMainQuest && !introCue.deerRewardShown && !G.tracingMode && Math.hypot(player.gx - 45.8, player.gy - 43.5) < 3.6) {
      introCue.deerRewardShown = true;
      for (const w of wildlife) {
        if (w.type === 'deer' && Math.hypot(w.gx - player.gx, w.gy - player.gy) < 6.0) {
          const ang = Math.atan2(w.gy - player.gy, w.gx - player.gx);
          w.wait = 0;
          w.tx = w.gx + Math.cos(ang) * 2.1;
          w.ty = w.gy + Math.sin(ang) * 2.1;
        }
      }
      dog.emotion = 'curious';
      dog.emotionTimer = 2.6;
      spawnInkSparkles(45.2, 43.2);
      showToast('遇見草原梅花鹿群！點此查看「鹽鹿貿易」→', () => openGlossaryNote('salt_deer_trade', false), 'high');
    }
    // Main-line micro-feedback #2 (Q6 / Decision A2): arriving at Wanli Creek north bank (<= 3.2 grid) auto-opens 1-page Wanli Hunter water-level card ONCE!
    if (onMainQuest && !G.state.ferryBriefed && !player.inWater && !G.activeNpc && !G.tracingMode && Math.hypot(player.gx - 50.8, player.gy - 47.4) <= 3.2) {
      const hunter = G.WORLD.npcs.find(n => n.id === 'npc_ferry_hunter');
      if (hunter) {
        G.state.ferryBriefed = true;
        saveState();
        player.path = [];
        player.moving = false;
        G.pendingNpcDialogue = null;
        openNpcDialogue(hunter, { briefingMode: true });
      }
    }

    const locEl = document.getElementById('loc-display');
    // Hysteresis: enter a landmark at <5.4, leave only at >7.4, and require a
    // new candidate to stay nearest for 0.9s — subtitle never flickers on borders.
    if (locState.id) {
      const cur = G.WORLD.landmarks.find(l => l.id === locState.id);
      if (!cur || Math.hypot(player.gx - cur.gx, player.gy - cur.gy) > 9.5) locState.id = null;
    }
    if (!locState.id && nearestLm && minD < 4.6) {
      if (locState.candidateId === nearestLm.id) {
        locState.candidateTime += dt;
        if (locState.candidateTime >= 1.8) { locState.id = nearestLm.id; locState.candidateId = null; locState.candidateTime = 0; }
      } else { locState.candidateId = nearestLm.id; locState.candidateTime = 0; }
    } else if (locState.candidateId && (!nearestLm || nearestLm.id !== locState.candidateId || minD >= 4.6)) {
      locState.candidateId = null; locState.candidateTime = 0;
    }
    // Water/land subtitle stickiness: require 1.2s stable before switching.
    if (locState.waterStable === undefined) { locState.waterStable = player.inWater; locState.waterTimer = 0; }
    if (player.inWater !== locState.waterStable) {
      locState.waterTimer += dt;
      if (locState.waterTimer >= 1.2) { locState.waterStable = player.inWater; locState.waterTimer = 0; }
    } else locState.waterTimer = 0;
    const locLm = locState.id ? G.WORLD.landmarks.find(l => l.id === locState.id) : null;
    let locText;
    if (G.tracingMode) {
      const base1620 = (player.inWater && !locLm)
        ? '1620s 倒風內海'
        : (locLm ? `1620s ${locLm.name}` : '1620s 倒風內海周邊');
      locText = `${base1620}・硫酸紙對照（點地標看明信片）`;
    } else if (locState.waterStable && !locLm) {
      const u = player.gx - player.gy;
      locText = u < -19 ? '外海沙洲與台灣海峽邊緣' : '倒風內海（今・學甲／麻豆／下營）';
    } else if (locLm) {
      locText = `${locLm.name}（${locLm.modernName}）`;
    } else {
      locText = '倒風內海周邊草原小徑';
    }
    if (locText !== locState.text) { locState.text = locText; locEl.textContent = locText; }
    updateQuestPill();

    const ships = G.WORLD.easterEggs.mistyShips;
    const sx = G.state.phase >= 2 ? ships.phase2Gx : ships.gx;
    const sy = G.state.phase >= 2 ? ships.phase2Gy : ships.gy;
    if (!G.state.shipsSeen && Math.hypot(player.gx - sx, player.gy - sy) < 3.4) {
      G.state.shipsSeen = true;
      saveState();
      showToast(G.state.phase >= 2 ? ships.narrationPhase2 : ships.narrationPhase1);
    }
  }
}

export function spawnInkSparkles(gx, gy) {
  for (let i = 0; i < 3; i++) {
    pushCapped(inkSparkles, {
      gx: gx + (Math.random() - 0.5) * 0.45,
      gy: gy + (Math.random() - 0.5) * 0.45,
      yOff: -34 - i * 8,
      angle: (Math.random() - 0.5) * 0.8,
      life: 1.0
    });
  }
}
