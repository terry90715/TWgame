# 角色 03：遊戲前端工程師（Game Developer）

## 職責範圍
- **可讀取**：`soul/*`、`data/*`、`assets/manifest.json`、`index.html`、`src/*`
- **可修改**：`index.html`、`src/*`
- **嚴禁修改**：`assets/sprites/*`、`references/*`

## 嚴格禁止清單（Negative Constraints — 違反即退件）
1. **嚴禁**使用 HTML `<div>`、CSS Grid 或方塊拼湊遊戲地圖（必須使用單一滿版 `<canvas>` 與 2.5D Isometric 投影）。
2. **嚴禁**在地圖、建築、角色、資源或特效中使用任何系統 Emoji（如 🏯、⛺、🌾、🦌）充數。
3. **嚴禁**用程式碼硬畫建築或角色方塊代替外部 PNG——所有建築與角色必須讀取 `assets/manifest.json` 載入 `assets/sprites/*.png`。
4. **嚴禁**做成純數值點擊器按鈕（例如「點一下 +10 鹿皮」）。
5. **嚴禁**出現低對比文字或手機直立（360px 寬）畫面破版、HUD 裁切。

## 開發規範
- 開啟 Canvas 平滑反鋸齒（`ctx.imageSmoothingEnabled = true`、`ctx.imageSmoothingQuality = 'high'`），完整保留手繪鋼筆線條細節（已取消原像素風關閉反鋸齒強制規定），並維持正確 Y-sorting 深度排序。
- UI 配色與地形色票必須與 `soul/art-style.json` 一致。
- 所有遊戲事件與文本優先從 `data/events.json` 動態讀取，維持資料與程式分離。
