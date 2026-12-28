import { G, cam, player } from './state.js';
import { POSTCARD_IMGS, MODERN_SVGS } from './postcard-assets.js';
import { closeDialogue, hideToast, escapeHtml, showToast, openGlossaryNote, updateCountersUI, getCompassDirLabel, getActiveQuest } from './ui-dialogue.js';
import { getNpcStandPoint, setPlayerDestination } from './collisions.js';

// ============================================================
// CHRONICLE MODAL
// ============================================================
export function openChronicleModal(tab = 'postcards', openLmId = null) {
  hideToast();
  closeDialogue();
  document.getElementById('gloss-note').classList.remove('show');
  G.activeTab = tab;
  G.selectedPostcardId = openLmId;
  G.postcardFlipped = false;
  renderChronicleModal();
  document.getElementById('chronicle-modal').classList.add('show');
}

export function renderChronicleModal() {
  document.getElementById('tab-postcards').classList.toggle('active', G.activeTab === 'postcards');
  document.getElementById('tab-glossary').classList.toggle('active', G.activeTab === 'glossary');
  const body = document.getElementById('chronicle-body');

  if (G.activeTab === 'postcards') {
    if (G.selectedPostcardId) {
      const lm = G.WORLD.landmarks.find(l => l.id === G.selectedPostcardId);
      const unlocked = G.state.unlockedLandmarks.includes(lm.id);
      const interviewed = G.state.interviewedLandmarks.includes(lm.id);
      const ancSrc = G.MANIFEST.sprites[lm.ancientSprite] ? G.MANIFEST.sprites[lm.ancientSprite].src : 'assets/sprites/gongxie.png';
      const modSvg = POSTCARD_IMGS[lm.id] ? `<img src="${POSTCARD_IMGS[lm.id]}" alt="${escapeHtml(lm.modernName)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">` : (MODERN_SVGS[lm.modernSketchId] || MODERN_SVGS.modern_madou);
      const activeQ = getActiveQuest();
      const nextStepLabel = activeQ
        ? `指引下一步：${activeQ.title}`
        : (!G.state.completedQuests.includes('quest_gourd_msg') ? '指引下一步：找麻豆社長老' : null);

      body.innerHTML = `
        <div class="flip-detail show">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <button class="btn-paper" id="btn-back-grid">← 返回明信片冊</button>
            <button class="btn-paper accent" id="btn-flip-card">${G.postcardFlipped ? '翻回背面・2026 描圖紙 ↻' : (unlocked ? '翻開 400 年前 ↻' : '預覽 1620s 背面 ↻')}</button>
          </div>
          <div class="flip-scene">
            <div class="flip-card${G.postcardFlipped ? ' flipped' : ''}" id="active-flip-card">
              <div class="flip-face flip-front">
                <div>
                  <span class="face-badge mod">背面・2026 描圖紙</span>
                  <div class="face-title">${escapeHtml(lm.modernName)}</div>
                  <div class="face-art">${modSvg}</div>
                  <div style="font-size:12px;font-weight:800;color:#2C3F52;margin-bottom:4px;">${escapeHtml(lm.modernTitle)}</div>
                  <div class="face-text">${escapeHtml(lm.modernBlurb)}</div>
                </div>
                <div style="font-size:11.5px;font-weight:800;color:#2C3F52;text-align:right;margin-top:8px;">${unlocked ? '點右上角「翻開 400 年前」看 1620s 原貌 →' : '尚未實地踏查，點下方按鈕立刻帶麻達前往 →'}</div>
              </div>
              <div class="flip-face flip-back">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="face-badge anc">正面・1620s 田野鋼筆淡彩</span>
                    ${interviewed ? '<span class="interview-stamp" style="position:static;">田野已訪談</span>' : (unlocked ? '' : '<span class="interview-stamp" style="position:static;border-color:#5E564C;color:#5E564C;">待踏查解鎖</span>')}
                  </div>
                  <div class="face-title">${escapeHtml(lm.name)}</div>
                  <div class="face-art" style="border-color:rgba(184,74,57,0.4);${unlocked ? '' : 'filter:grayscale(0.6) opacity(0.65);'}"><img src="${ancSrc}" alt="${escapeHtml(lm.name)}"></div>
                  <div class="callout-row">${(lm.calloutLabels || []).map(c => `<span class="callout-chip">${escapeHtml(c)}</span>`).join('')}</div>
                  <div class="face-text" style="margin-top:6px;">${unlocked ? escapeHtml(lm.ancientBlurb) : '踏上這片 1620 年代的土地並拜訪當地族人後，即可完整收藏此處的田野見聞。'}</div>
                  ${unlocked ? `<div class="bridge-note">${escapeHtml(lm.bridgeLine)}</div>` : ''}
                </div>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:8px;width:100%;">
            <button class="btn-paper primary" id="btn-goto-lm" style="flex:1;padding:8px;">前往「${escapeHtml(lm.name)}」</button>
            ${nextStepLabel ? `<button class="btn-paper accent" id="btn-guide-next" style="flex:1;padding:8px;">${escapeHtml(nextStepLabel)}</button>` : ''}
          </div>
        </div>
      `;
      document.getElementById('btn-back-grid').onclick = () => { G.selectedPostcardId = null; renderChronicleModal(); };
      document.getElementById('btn-flip-card').onclick = () => {
        G.postcardFlipped = !G.postcardFlipped;
        document.getElementById('active-flip-card').classList.toggle('flipped', G.postcardFlipped);
        document.getElementById('btn-flip-card').textContent = G.postcardFlipped ? '翻回背面・2026 描圖紙 ↻' : (unlocked ? '翻開 400 年前 ↻' : '預覽 1620s 背面 ↻');
      };
      document.getElementById('btn-goto-lm').onclick = () => {
        document.getElementById('chronicle-modal').classList.remove('show');
        if (G.tracingMode) {
          G.tracingMode = false;
          document.getElementById('btn-tracing').classList.remove('active');
          updateCountersUI();
        }
        setPlayerDestination(lm.gx, lm.gy);
        cam.manualPan = false;
        showToast(`麻達出發前往「${lm.name}」！`);
      };
      const nextBtn = document.getElementById('btn-guide-next');
      if (nextBtn) {
        nextBtn.onclick = () => {
          document.getElementById('chronicle-modal').classList.remove('show');
          if (G.tracingMode) {
            G.tracingMode = false;
            document.getElementById('btn-tracing').classList.remove('active');
            updateCountersUI();
          }
          cam.manualPan = false;
          if (activeQ) {
            const targetNpc = G.WORLD && activeQ.target ? G.WORLD.npcs.find(n => n.id === activeQ.target) : null;
            if (targetNpc) {
              const sp = getNpcStandPoint(targetNpc);
              setPlayerDestination(sp.gx, sp.gy);
            } else {
              setPlayerDestination(activeQ.targetGx, activeQ.targetGy);
            }
            showToast(`指引下一步：前往「${activeQ.title}」`);
          } else {
            const elder = G.WORLD.npcs.find(n => n.id === 'npc_elder');
            if (elder) {
              const sp = getNpcStandPoint(elder);
              setPlayerDestination(sp.gx, sp.gy);
              showToast('麻達走向公廨前的麻豆社長老');
            }
          }
        };
      }
      return;
    }

    body.innerHTML = `<div class="landmark-grid">${G.WORLD.landmarks.map(lm => {
      const unlocked = G.state.unlockedLandmarks.includes(lm.id);
      const interviewed = G.state.interviewedLandmarks.includes(lm.id);
      if (!unlocked) {
        const dir = getCompassDirLabel(lm.gx - player.gx, lm.gy - player.gy);
        return `
          <div class="lm-card locked">
            <div class="lm-thumb"><div class="q-mark">?</div></div>
            <div class="lm-name">${escapeHtml(lm.name)}</div>
            <div class="lm-mod">往${dir}探索即自動解鎖</div>
          </div>
        `;
      }
      const modSvg = POSTCARD_IMGS[lm.id] ? `<img src="${POSTCARD_IMGS[lm.id]}" alt="${escapeHtml(lm.modernName)}">` : (MODERN_SVGS[lm.modernSketchId] || MODERN_SVGS.modern_madou);
      return `
        <div class="lm-card" data-lm-id="${lm.id}">
          ${interviewed ? '<span class="interview-stamp">已訪談</span>' : ''}
          <div class="lm-thumb">${modSvg}</div>
          <div class="lm-name">${escapeHtml(lm.name)}</div>
          <div class="lm-mod">${escapeHtml(lm.modernName)}</div>
        </div>
      `;
    }).join('')}</div>`;

    body.querySelectorAll('.lm-card[data-lm-id]').forEach(el => {
      el.onclick = () => { G.selectedPostcardId = el.dataset.lmId; G.postcardFlipped = false; renderChronicleModal(); };
    });
  } else {
    const unlockedList = G.GLOSSARY.entries.filter(e => G.state.unlockedGlossary.includes(e.id));
    const lockedList = G.GLOSSARY.entries.filter(e => !G.state.unlockedGlossary.includes(e.id));
    const nextClues = lockedList.slice(0, 2);
    const restLocked = lockedList.slice(2);

    const renderUnlockedCard = e => {
      const thumbHtml = (e.illustration && e.illustration.src)
        ? `<img src="${e.illustration.src}" alt="${escapeHtml(e.term)}">`
        : `<div class="gn-thumb-concept">${escapeHtml(e.illustration ? e.illustration.concept : e.term)}</div>`;
      return `
        <div class="gloss-card" data-gloss-card="${e.id}">
          <div class="gloss-icon-box">${thumbHtml}</div>
          <div class="gloss-term-title">${escapeHtml(e.term)}</div>
          <div class="gloss-hint">${escapeHtml(e.category)}</div>
        </div>
      `;
    };
    const renderLockedCard = e => `
      <div class="gloss-card locked">
        <div class="gloss-icon-box"><div class="q-mark">?</div></div>
        <div class="gloss-term-title">待探索詞條</div>
        <div class="gloss-hint">線索：${escapeHtml(e.landmarkHint || '探索倒風內海對話')}</div>
      </div>
    `;

    let html = '';
    if (unlockedList.length > 0) {
      html += `<div class="gloss-sec-title"><span>已收錄田野詞條</span><span>${unlockedList.length} / ${G.GLOSSARY.entries.length}</span></div>`;
      html += `<div class="gloss-grid">${unlockedList.map(renderUnlockedCard).join('')}</div>`;
    } else {
      html += `<div style="background:#EFE8D8;border-radius:10px;padding:10px;font-size:12px;line-height:1.55;margin-bottom:10px;">靠近聚落族人對話，點擊句中帶<strong>虛線底線</strong>的西拉雅詞彙即可立刻收錄！</div>`;
    }
    if (nextClues.length > 0) {
      html += `<div class="gloss-sec-title"><span>下一站可遇見的線索</span></div>`;
      html += `<div class="gloss-grid">${nextClues.map(renderLockedCard).join('')}</div>`;
    }
    if (restLocked.length > 0) {
      html += `<button class="drawer-btn" id="btn-toggle-locked">${G.showLockedGlossaryDrawer ? '收起其餘待探索線索 ▴' : `展開其餘 ${restLocked.length} 個待探索線索 ▾`}</button>`;
      if (G.showLockedGlossaryDrawer) {
        html += `<div class="gloss-grid">${restLocked.map(renderLockedCard).join('')}</div>`;
      }
    }

    body.innerHTML = html;
    body.querySelectorAll('.gloss-card[data-gloss-card]').forEach(el => {
      el.onclick = () => {
        document.getElementById('chronicle-modal').classList.remove('show');
        openGlossaryNote(el.dataset.glossCard, false);
      };
    });
    const drawerBtn = document.getElementById('btn-toggle-locked');
    if (drawerBtn) {
      drawerBtn.onclick = () => { G.showLockedGlossaryDrawer = !G.showLockedGlossaryDrawer; renderChronicleModal(); };
    }
  }
}
