import { G, cam, player, dog, dustPuffs, RACE_START } from './state.js';
import { closeDialogue, hideToast, completeQuest } from './ui-dialogue.js';
import { getNpcStandPoint } from './collisions.js';
import { spawnInkSparkles } from './simulation.js';

// ============================================================
// REAL ON-CANVAS DOUZOU RACE (Wait-for-first-tap, live running, exit & replay!)
// ============================================================
export function getSialongRivalNpc() {
  return G.WORLD ? G.WORLD.npcs.find(n => n.id === 'npc_sialong_rival') : null;
}

export function startDouzouRace() {
  closeDialogue();
  hideToast();
  const rival = getSialongRivalNpc();
  if (rival && !G.raceRivalOrig) {
    G.raceRivalOrig = { gx: rival.gx, gy: rival.gy };
  }
  G.raceState = 'ready';
  G.racePlayerProg = 0;
  G.racePlayerSmooth = 0;
  G.raceRivalProg = 0;
  G.raceRivalPhase = 0;
  G.raceBurst = 0;

  // Position Mada, Black Dog, and Sialong Rival side-by-side at the Start Line of the grass track!
  player.path = [];
  player.inWater = false;
  player.gx = RACE_START.gx;
  player.gy = RACE_START.gy;
  player.dir = 1;
  player.anim.dir = 1;
  player.anim.flipScaleX = 1;
  dog.gx = RACE_START.gx - 0.3;
  dog.gy = RACE_START.gy + 0.95;
  dog.vx = 0; dog.vy = 0;
  dog.dir = 1;
  dog.anim.dir = 1;
  dog.anim.flipScaleX = 1;
  dog.sitting = false;
  if (rival) {
    rival.gx = RACE_START.gx + 0.1;
    rival.gy = RACE_START.gy - 1.15;
  }

  cam.manualPan = false;
  cam.targetSafeOffsetY = -88;
  cam.targetZoom = 1.02;

  document.getElementById('race-player').style.width = '0%';
  document.getElementById('race-rival').style.width = '0%';
  document.getElementById('race-status').textContent = '準備就緒！點擊下方「跨步奔馳！」立即開跑';
  document.getElementById('douzou-live').style.display = 'block';
  document.getElementById('douzou-result').classList.remove('show');
  document.getElementById('douzou-bar').classList.add('show');
}

export function exitDouzouRace() {
  const rival = getSialongRivalNpc();
  if (rival && G.raceRivalOrig) {
    rival.gx = G.raceRivalOrig.gx;
    rival.gy = G.raceRivalOrig.gy;
  }
  // Place Mada safely beside Sialong Rival (zero overlap!)
  if (rival) {
    const stand = getNpcStandPoint(rival);
    player.gx = stand.gx;
    player.gy = stand.gy;
    dog.gx = stand.gx - 1.1;
    dog.gy = stand.gy + 0.85;
    dog.vx = 0; dog.vy = 0;
  }
  G.raceState = 'idle';
  cam.targetSafeOffsetY = 0;
  document.getElementById('douzou-bar').classList.remove('show');
}

export function initDouzouBindings() {
  document.getElementById('btn-exit-race').addEventListener('click', exitDouzouRace);
  document.getElementById('btn-race-done').addEventListener('click', exitDouzouRace);
  document.getElementById('btn-race-again').addEventListener('click', startDouzouRace);

  document.getElementById('btn-sprint').addEventListener('click', () => {
    if (G.raceState !== 'ready' && G.raceState !== 'running') return;
    if (G.raceState === 'ready') {
      G.raceState = 'running';
      document.getElementById('race-status').textContent = '衝刺中！快速連點「跨步奔馳！」超越蕭壠社麻達！';
    }
    G.racePlayerProg = Math.min(100, G.racePlayerProg + 11.5);
    G.raceBurst = 1.0;
    player.anim.walkPhase += 2.1;
    player.walkFrameIdx = Math.floor(player.anim.walkPhase / 1.4) % 4;
    document.getElementById('race-player').style.width = G.racePlayerProg.toFixed(0) + '%';

    // Instant tactile button bounce + ground dust & ink speed burst!
    const btn = document.getElementById('btn-sprint');
    btn.classList.remove('sprint-pulse');
    void btn.offsetWidth;
    btn.classList.add('sprint-pulse');
    dustPuffs.push({ gx: player.gx - 0.3, gy: player.gy + 0.1, r: 3.0, life: 0.75 });
    spawnInkSparkles(player.gx - 0.3, player.gy);

    if (G.racePlayerProg >= 100) finishDouzouRace(true);
  });
}

export function finishDouzouRace(playerWon) {
  G.raceState = 'finished';
  G.racePlayerProg = playerWon ? 100 : G.racePlayerProg;
  G.raceRivalProg = playerWon ? G.raceRivalProg : 100;
  document.getElementById('race-player').style.width = Math.min(100, G.racePlayerProg).toFixed(0) + '%';
  document.getElementById('race-rival').style.width = Math.min(100, G.raceRivalProg).toFixed(0) + '%';
  completeQuest('quest_betel_douzou');

  document.getElementById('douzou-live').style.display = 'none';
  document.getElementById('race-result-text').textContent = playerWon
    ? '蕭壠社麻達氣喘吁吁地豎起大拇指：「太俐落啦！你的腳力簡直快過奔馬！這串新鮮檳榔送你當作這場鬥走的冠軍賀禮！」'
    : '蕭壠社麻達笑著拍拍你的肩膀：「哈哈，這次慢了我半步——不過你身旁那隻台灣黑土狗四條腿衝刺得比咱們兩個都還快啊！要不要喘口氣再比一場？」';
  document.getElementById('douzou-result').classList.add('show');
}
