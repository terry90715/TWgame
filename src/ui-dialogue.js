import { G, cam, player, introCue, saveState } from './state.js';
import { getNpcStandPoint, setPlayerDestination } from './collisions.js';
import { startDouzouRace } from './douzou.js';
import { openChronicleModal } from './ui-chronicle.js';
import { spawnInkSparkles } from './simulation.js';
import { emitAudioEvent } from './audio-hooks.js';

// ============================================================
// SINGLE-SLOT PRIORITY TOAST (Q16: High-priority never overwritten by normal!)
// ============================================================
let toastTimer = null;
export function hideToast(onlyPriority = null) {
  if (onlyPriority && G.toastPriority !== onlyPriority) return;
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  G.toastAction = null;
  G.toastPriority = 'normal';
  el.classList.remove('show', 'clickable', 'tracing-compact');
}
export function showToast(msg, onClick = null, priority = 'normal') {
  if (G.activeNpc || document.getElementById('gloss-note').classList.contains('show')) return;
  const el = document.getElementById('toast');
  // Never let a low/normal hint overwrite an active high-priority reward toast!
  if (priority === 'normal' && el.classList.contains('show') && G.toastPriority === 'high') return;
  el.textContent = msg;
  G.toastAction = onClick;
  G.toastPriority = priority;
  el.classList.toggle('clickable', Boolean(onClick));
  el.classList.toggle('tracing-compact', G.tracingMode);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show', 'clickable', 'tracing-compact');
    G.toastAction = null;
    G.toastPriority = 'normal';
  }, onClick || priority === 'high' ? 3800 : (G.tracingMode ? 1900 : 2300));
}

// ============================================================
// DIALOGUE & FIELD GLOSSARY (SINGLE-LAYER + CAMERA SAFE OFFSET!)
// ============================================================
export function escapeHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
export function formatDialogueWithGlossary(text) {
  if (!G.GLOSSARY) return escapeHtml(text);
  const pairs = [];
  for (const entry of G.GLOSSARY.entries) {
    const terms = new Set([entry.term, ...(entry.aliases || [])]);
    for (const alias of terms) {
      if (alias && alias.length >= 2) pairs.push({ alias, entry });
    }
  }
  pairs.sort((a, b) => b.alias.length - a.alias.length);

  let parts = [{ text, entry: null }];
  for (const { alias, entry } of pairs) {
    const nextParts = [];
    for (const p of parts) {
      if (p.entry) { nextParts.push(p); continue; }
      let idx = p.text.indexOf(alias);
      if (idx === -1) { nextParts.push(p); continue; }
      let cur = p.text;
      while (idx !== -1) {
        if (idx > 0) nextParts.push({ text: cur.slice(0, idx), entry: null });
        nextParts.push({ text: alias, entry });
        cur = cur.slice(idx + alias.length);
        idx = cur.indexOf(alias);
      }
      if (cur.length > 0) nextParts.push({ text: cur, entry: null });
    }
    parts = nextParts;
  }

  return parts.map(p => {
    if (!p.entry) return escapeHtml(p.text);
    const unlocked = G.state.unlockedGlossary.includes(p.entry.id);
    return `<button class="gloss-link${unlocked ? ' unlocked' : ''}" data-gloss-id="${p.entry.id}">${escapeHtml(p.text)}</button>`;
  }).join('');
}

export function openGlossaryNote(glossId, fromDialogue = false) {
  hideToast();
  const entry = G.GLOSSARY.entries.find(e => e.id === glossId);
  if (!entry) return;

  const isNew = !G.state.unlockedGlossary.includes(entry.id);
  if (isNew) {
    G.state.unlockedGlossary.push(entry.id);
    saveState();
    updateCountersUI();
  }

  const dialogueEl = document.getElementById('dialogue-box');
  G.restoreDialogueAfterGloss = Boolean(G.activeNpc) && (fromDialogue || dialogueEl.classList.contains('show'));
  dialogueEl.classList.remove('show'); // never stack glossary card over dialogue card

  const thumb = document.getElementById('gn-thumb');
  if (entry.illustration && entry.illustration.src) {
    thumb.innerHTML = `<img src="${entry.illustration.src}" alt="${escapeHtml(entry.term)}">`;
  } else {
    thumb.innerHTML = `<div class="gn-thumb-concept">手繪意象<br>${escapeHtml(entry.illustration ? entry.illustration.concept : entry.term)}</div>`;
  }
  document.getElementById('gn-title').textContent = entry.term;
  document.getElementById('gn-cat').textContent = entry.category;
  document.getElementById('gn-desc').textContent = entry.summary;
  document.getElementById('gn-saved').textContent = isNew ? '新收錄至田野辭典！' : '已收錄於田野辭典';
  document.getElementById('gloss-note').classList.add('show');
}

export function closeGlossaryNote() {
  document.getElementById('gloss-note').classList.remove('show');
  if (G.restoreDialogueAfterGloss && G.activeNpc) {
    G.restoreDialogueAfterGloss = false;
    renderDialogueUI();
    document.getElementById('dialogue-box').classList.add('show');
  }
}

export function getNpcSpriteKey(npc) {
  if (npc.id === 'npc_bakaloan_ally') return 'npc_bakaloan_ally';
  if (G.MANIFEST && G.MANIFEST.sprites[`npc_${npc.sprite}`]) return `npc_${npc.sprite}`;
  if (G.MANIFEST && G.MANIFEST.sprites[npc.sprite]) return npc.sprite;
  return (npc.sprite === 'wangyi' || npc.sprite === 'villager_f') ? 'villager_f' : 'villager_f2';
}

export function openNpcDialogue(npc, opts = {}) {
  hideToast(); // Immediately purge any active toast — ZERO ghosting behind dialogue card!
  document.getElementById('gloss-note').classList.remove('show');
  G.restoreDialogueAfterGloss = false;
  G.activeNpc = npc;
  G.briefingMode = Boolean(opts.briefingMode);
  G.deliveryCtaLmId = null;
  introCue.active = false;
  emitAudioEvent('vo_npc_greet', { npcId: npc.id });

  cam.targetSafeOffsetY = -108;
  cam.manualPan = false;

  if (npc.landmarkId && !G.state.interviewedLandmarks.includes(npc.landmarkId)) {
    G.state.interviewedLandmarks.push(npc.landmarkId);
    saveState();
  }
  if (npc.landmarkId) unlockLandmark(npc.landmarkId, false);

  let justCompletedGourdMsg = false;
  if (npc.completesQuest && !G.state.completedQuests.includes(npc.completesQuest)) {
    if (!G.state.acceptedQuests.includes(npc.completesQuest)) G.state.acceptedQuests.push(npc.completesQuest);
    completeQuest(npc.completesQuest);
    if (npc.completesQuest === 'quest_gourd_msg') {
      justCompletedGourdMsg = true;
      G.deliveryCtaLmId = 'bakaloan_village';
      unlockLandmark('bakaloan_village', false);
      if (!G.state.unlockedGlossary.includes('gudai_wine')) {
        G.state.unlockedGlossary.push('gudai_wine');
        saveState();
      }
      updateCountersUI();
      spawnInkSparkles(npc.gx, npc.gy);
      introCue.pendingDeliveryToast = true;
    }
  }
  if (npc.questId && !G.state.acceptedQuests.includes(npc.questId) && !G.state.completedQuests.includes(npc.questId)) {
    G.state.acceptedQuests.push(npc.questId);
    saveState();
    updateCountersUI();
    updateQuestPill();
    spawnInkSparkles(npc.gx, npc.gy);
  }

  const dlgs = npc.dialogues;
  const questDoneForNpc = (npc.questId && G.state.completedQuests.includes(npc.questId)) ||
                          (npc.completesQuest && G.state.completedQuests.includes(npc.completesQuest) && !justCompletedGourdMsg);
  if (G.briefingMode && npc.id === 'npc_ferry_hunter') {
    // Q6: Concise 1-page Wanli Creek north-bank water-level card!
    G.activeDialogueLines = [
      '今天灣裏溪水勢平緩，暗泥卻深得很——把防水的鹿脂小葫蘆繫穩，點一下溪水就能踏上竹筏往南到目加溜灣社！'
    ];
  } else if (G.state.phase >= 2 && dlgs.phase2) {
    G.activeDialogueLines = dlgs.phase2;
  } else if (questDoneForNpc && dlgs.phase1_quest_done) {
    G.activeDialogueLines = dlgs.phase1_quest_done;
  } else {
    G.activeDialogueLines = dlgs.phase1 || ['願祖靈保佑你一路平安。'];
  }
  G.activeDialogueIndex = 0;
  renderDialogueUI();
  document.getElementById('dialogue-box').classList.add('show');
}

export function renderDialogueUI() {
  if (!G.activeNpc) return;
  const lm = G.WORLD.landmarks.find(l => l.id === G.activeNpc.landmarkId);
  const spKey = getNpcSpriteKey(G.activeNpc);
  const spInfo = G.MANIFEST.sprites[spKey];
  document.getElementById('dlg-avatar').innerHTML = spInfo ? `<img src="${spInfo.src}" alt="${escapeHtml(G.activeNpc.name)}">` : '';
  document.getElementById('dlg-name').textContent = G.activeNpc.name;
  document.getElementById('dlg-loc').textContent = lm ? lm.name : '倒風內海';
  document.getElementById('dlg-page').textContent = `${G.activeDialogueIndex + 1} / ${G.activeDialogueLines.length}`;
  document.getElementById('dlg-body').innerHTML = formatDialogueWithGlossary(G.activeDialogueLines[G.activeDialogueIndex] || '');

  const actions = document.getElementById('dlg-actions');
  actions.innerHTML = '';

  if (G.activeNpc.id === 'npc_sialong_rival') {
    const done = G.state.completedQuests.includes('quest_betel_douzou');
    const raceBtn = document.createElement('button');
    raceBtn.className = 'btn-paper accent';
    raceBtn.textContent = done ? '再比一場鬥走！' : '來場鬥走！';
    raceBtn.onclick = startDouzouRace;
    actions.appendChild(raceBtn);
  }

  const isLastPage = G.activeDialogueIndex >= G.activeDialogueLines.length - 1;
  if (!isLastPage) {
    const nextBtn = document.createElement('button');
    nextBtn.className = 'btn-paper primary';
    nextBtn.textContent = '下一句';
    nextBtn.onclick = () => { G.activeDialogueIndex++; renderDialogueUI(); };
    actions.appendChild(nextBtn);
  } else if (G.deliveryCtaLmId) {
    // Q8: Direct primary CTA button on Bakaloan delivery last page!
    const lmId = G.deliveryCtaLmId;
    const ctaBtn = document.createElement('button');
    ctaBtn.className = 'btn-paper accent';
    ctaBtn.textContent = '翻開 400 年前目加溜灣明信片';
    ctaBtn.onclick = () => {
      introCue.pendingDeliveryToast = false;
      closeDialogue();
      openChronicleModal('postcards', lmId, true);
    };
    actions.appendChild(ctaBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.className = G.briefingMode ? 'btn-paper primary' : 'btn-paper';
  closeBtn.textContent = G.briefingMode ? '出發渡溪' : '收起';
  closeBtn.onclick = closeDialogue;
  actions.appendChild(closeBtn);
}

export function closeDialogue() {
  if (G.activeNpc) {
    G.activeNpc.bubbleSuppressUntil = G.elapsed + 8.0;
  }
  G.activeNpc = null;
  G.briefingMode = false;
  G.deliveryCtaLmId = null;
  cam.targetSafeOffsetY = 0;
  document.getElementById('dialogue-box').classList.remove('show');
  if (introCue.pendingDeliveryToast) {
    introCue.pendingDeliveryToast = false;
    showToast('口信送達目加溜灣社！已收錄「目加溜灣社」明信片與「姑待酒」→', () => {
      openChronicleModal('postcards', 'bakaloan_village', true);
    }, 'high');
  }
}

export function completeQuest(questId) {
  if (G.state.completedQuests.includes(questId)) return;
  G.state.completedQuests.push(questId);
  const q = G.WORLD.quests.find(x => x.id === questId);
  if (q && !G.activeNpc) showToast(`完成託付：${q.title}`);
  saveState();
  updateQuestPill();
  checkPhase2Trigger();
}

export function checkPhase2Trigger() {
  // Phase 2 (大員白帆) frozen during Vertical Slice unless explicitly enabled by threshold
  if (G.state.phase === 1 && G.state.completedQuests.length >= (G.WORLD.phase2QuestThreshold || 99)) {
    G.state.phase = 2;
    saveState();
    updateCountersUI();
    closeDialogue();
    openStoryModal(G.WORLD.phase2Banner.subtitle, G.WORLD.phase2Banner.title, G.WORLD.phase2Banner.text);
  }
}

export function unlockLandmark(lmId, showNotify = true) {
  if (!G.state.unlockedLandmarks.includes(lmId)) {
    G.state.unlockedLandmarks.push(lmId);
    saveState();
    updateCountersUI();
    emitAudioEvent('sfx_gloss_unlock', { landmarkId: lmId });
    const lm = G.WORLD.landmarks.find(l => l.id === lmId);
    if (showNotify && lm) {
      showToast(`解鎖地標明信片：${lm.name}（點此翻看 400 年前 →）`, () => {
        openChronicleModal('postcards', lm.id);
      }, 'high');
    }
  }
}

export function openStoryModal(sub, title, text, extraAction = null) {
  hideToast();
  document.getElementById('gloss-note').classList.remove('show');
  document.getElementById('dialogue-box').classList.remove('show');
  G.activeNpc = null;
  cam.targetSafeOffsetY = 0;

  document.getElementById('story-sub').textContent = sub;
  document.getElementById('story-title').textContent = title;
  document.getElementById('story-text').innerHTML = formatDialogueWithGlossary(text);

  const actions = document.getElementById('story-actions');
  actions.innerHTML = '';
  if (extraAction) {
    const b = document.createElement('button');
    b.className = 'btn-paper accent';
    b.textContent = extraAction.label;
    b.onclick = () => {
      document.getElementById('story-modal').classList.remove('show');
      extraAction.onClick();
    };
    actions.appendChild(b);
  }
  const ok = document.createElement('button');
  ok.className = 'btn-paper primary';
  ok.textContent = '繼續探索';
  ok.onclick = () => document.getElementById('story-modal').classList.remove('show');
  actions.appendChild(ok);

  document.getElementById('story-modal').classList.add('show');
}

export function getActiveQuest() {
  if (!G.WORLD) return null;
  return G.WORLD.quests.find(q => G.state.acceptedQuests.includes(q.id) && !G.state.completedQuests.includes(q.id)) || null;
}

export function getCompassDirLabel(dx, dy) {
  const sx = dx - dy; // East +
  const sy = dx + dy; // South +
  const ang = Math.atan2(sy, sx) * 180 / Math.PI;
  if (ang >= -22.5 && ang < 22.5) return '正東';
  if (ang >= 22.5 && ang < 67.5) return '東南';
  if (ang >= 67.5 && ang < 112.5) return '正南';
  if (ang >= 112.5 && ang < 157.5) return '西南';
  if (ang >= 157.5 || ang < -157.5) return '正西';
  if (ang >= -157.5 && ang < -112.5) return '西北';
  if (ang >= -112.5 && ang < -67.5) return '正北';
  return '東北';
}

let lastQuestPillHtml = '';
export function setPillHtml(pill, html) {
  if (html !== lastQuestPillHtml) { lastQuestPillHtml = html; pill.innerHTML = html; }
}
export function updateQuestPill() {
  const pill = document.getElementById('quest-pill');
  const q = getActiveQuest();
  if (q) {
    const dir = getCompassDirLabel(q.targetGx - player.gx, q.targetGy - player.gy);
    pill.innerHTML = `<strong>託付（${dir}）</strong>${escapeHtml(q.hint)}`;
    pill.classList.add('show');
  } else if (G.WORLD && !G.state.completedQuests.includes('quest_gourd_msg')) {
    const elder = G.WORLD.npcs.find(n => n.id === 'npc_elder');
    const dir = elder ? getCompassDirLabel(elder.gx - player.gx, elder.gy - player.gy) : '東北';
    pill.innerHTML = `<strong>指引（${dir}）</strong>前往公廨前找麻豆社長老接取口信`;
    pill.classList.add('show');
  } else if (G.WORLD) {
    // After main quest: always show a next-step hint, never stale, never blank
    const locked = G.WORLD.landmarks.find(l => !G.state.unlockedLandmarks.includes(l.id));
    if (locked) {
      const dir = getCompassDirLabel(locked.gx - player.gx, locked.gy - player.gy);
      pill.innerHTML = `<strong>探索（${dir}）</strong>前往${escapeHtml(locked.name)}收集明信片（${G.state.unlockedLandmarks.length}/${G.WORLD.landmarks.length}）`;
    } else {
      pill.innerHTML = `<strong>田野漫遊</strong>六處地標已收齊，開硫酸紙對照今昔`;
    }
    pill.classList.add('show');
  } else {
    pill.classList.remove('show');
  }
}

export function updateCountersUI() {
  const lmTotal = G.WORLD ? G.WORLD.landmarks.length : 6;
  const glTotal = G.GLOSSARY ? G.GLOSSARY.entries.length : 16;
  document.getElementById('chronicle-count').textContent = `${G.state.unlockedLandmarks.length}/${lmTotal}`;
  document.getElementById('tab-postcards').textContent = `地標明信片 (${G.state.unlockedLandmarks.length}/${lmTotal})`;
  document.getElementById('tab-glossary').textContent = `田野辭典 (${G.state.unlockedGlossary.length}/${glTotal})`;

  // Decision A1: Lower-left circular carry-item gourd badge visible while carrying Elder's gourd message!
  const carryingGourd = G.state.acceptedQuests.includes('quest_gourd_msg') && !G.state.completedQuests.includes('quest_gourd_msg');
  const carryEl = document.getElementById('carry-badge');
  if (carryEl) carryEl.classList.toggle('show', carryingGourd);

  const phasePill = document.getElementById('phase-pill');
  if (G.tracingMode) {
    phasePill.textContent = '硫酸紙透視中';
    phasePill.className = 'status-pill tracing-on';
  } else if (G.state.phase >= 2) {
    phasePill.textContent = '第二階段・大員白帆';
    phasePill.className = 'status-pill phase2';
  } else {
    phasePill.textContent = '1620s 初・田野漫遊';
    phasePill.className = 'status-pill';
  }
}

export function initDialogueBindings() {
  document.getElementById('toast').addEventListener('click', () => {
    if (G.toastAction) {
      const fn = G.toastAction;
      hideToast();
      fn();
    }
  });

  const carryEl = document.getElementById('carry-badge');
  if (carryEl) {
    carryEl.addEventListener('click', () => {
      emitAudioEvent('sfx_ui_tap', { target: 'carry_gourd' });
      openGlossaryNote('gourd', false);
    });
  }

  document.getElementById('quest-pill').addEventListener('click', () => {
    if (G.tracingMode) {
      G.tracingMode = false;
      document.getElementById('btn-tracing').classList.remove('active');
      updateCountersUI();
    }
    const q = getActiveQuest();
    if (q) {
      cam.manualPan = false;
      // Q2: When carrying Elder's gourd message on north bank of Wanli Creek, walk to north-bank ferry and STOP for manual raft crossing!
      if (q.id === 'quest_gourd_msg' && (player.gx + player.gy) < 103) {
        const hunter = G.WORLD && G.WORLD.npcs.find(n => n.id === 'npc_ferry_hunter');
        if (hunter) {
          const sp = getNpcStandPoint(hunter);
          G.pendingNpcDialogue = null;
          setPlayerDestination(sp.gx, sp.gy);
          showToast('麻達走向灣裏溪北岸渡口，到岸後可親手撐筏渡溪！');
          return;
        }
      }
      const targetNpc = G.WORLD && q.target ? G.WORLD.npcs.find(n => n.id === q.target) : null;
      if (targetNpc) {
        const sp = getNpcStandPoint(targetNpc);
        G.pendingNpcDialogue = targetNpc;
        setPlayerDestination(sp.gx, sp.gy);
      } else {
        setPlayerDestination(q.targetGx, q.targetGy);
      }
      showToast(`麻達正朝「${q.title}」出發！`);
      return;
    }
    const elder = G.WORLD && G.WORLD.npcs.find(n => n.id === 'npc_elder');
    if (elder && !G.state.completedQuests.includes('quest_gourd_msg')) {
      cam.manualPan = false;
      const sp = getNpcStandPoint(elder);
      G.pendingNpcDialogue = elder;
      setPlayerDestination(sp.gx, sp.gy);
      showToast('麻達走向公廨前的麻豆社長老');
    }
  });
}
