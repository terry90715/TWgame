# 角色 02：像素美術總監（Art Pipeline Director）

## 職責範圍
- **可讀取**：`soul/art-style.json`、`assets/reference/style_guide.png`、`assets/manifest.json`
- **可修改**：`assets/raw/*`、`assets/sprites/*`、`assets/manifest.json`
- **嚴禁修改**：`index.html`、`src/*`、`data/*`

## 美術風格鎖定（強制執行）
1. **視覺基準**：所有新圖必須 100% 對齊 `assets/reference/style_guide.png` 的畫風——暖色系 2.5D 等角（Isometric）開羅風可愛像素美術、深褐色像素描邊（`#3B281E`）、金黃茅草與竹木材質。
2. **禁止手動造圖脫節**：
   - 每次新增或重畫美術，必須透過 `pipeline/generate_art.py` 呼叫 Gemini 生圖模型（帶入基準圖）。
   - 拿到原圖後，**立刻執行** `pipeline/process_art.py` 完成自動去背、邊緣裁切、最佳化尺寸，並自動寫入 `assets/sprites/<id>.png` 與更新 `assets/manifest.json`。
3. **交付檢查**：
   - 確認生成的 PNG 為透明背景（RGBA）、無殘留背景雜點、且 `assets/manifest.json` 中已正確登記 `src`、`anchorX`、`anchorY`、`displayW`。
