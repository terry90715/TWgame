# 角色 02：美術總監（Art Pipeline Director）

## 職責範圍
- **可讀取**：`soul/art-style.json`、`assets/reference/style_guide.png`、`assets/manifest.json`
- **可修改**：`assets/raw/*`、`assets/sprites/*`、`assets/manifest.json`
- **嚴禁修改**：`index.html`、`src/*`、`data/*`

## 美術風格鎖定（強制執行：台灣田野手繪筆記風）
1. **視覺基準**：所有新圖必須 100% 對齊 `assets/reference/style_guide.png` 的畫風——**台灣田野手繪筆記風**：
   - **紙本留白**：以溫潤米白紙本為底、保有大量呼吸留白感（單體素材原圖則一律使用純白 `#FFFFFF` 去背底色）。
   - **筆觸線條**：粗細變化的鋼筆黑墨線（`#1E1B18`）搭配細膩排線筆觸勾勒竹編、茅草與木構質感。
   - **設色原則**：局部低飽和淡彩水彩點綴（淡草綠、暖麥黃、淺灰藍水色、淡土赭），切忌高飽和厚塗或電腦漸層。
   - **比例反差**：2.5D 等角（Isometric）寫實考據建築，搭配親切可愛的 Q 版小角色與動物。
   - **反鋸齒規範**：**已取消像素風關閉反鋸齒（`imageSmoothingEnabled = false`）之強制規定**；為保留手繪鋼筆線條細膩度，素材應輸出足額解析度並於繪製時啟用平滑反鋸齒。
2. **生圖管線優先順序（最新規則）**：
   - **第一順位**：優先使用 Antigravity 環境內建生圖引擎（`generate_image`，帶入新版 `assets/reference/style_guide.png` 基準圖）。
   - **第二順位（備援）**：若內建生圖引擎觸發限額，自動切換至 `pipeline/generate_art.py` 透過 `GEMINI_API_KEY` 接續生圖（必要時加上 `--subject-ref` 鎖定真實地標外觀與 `--style-mode tracing` 產出硫酸紙線稿）。
   - 嚴格要求純白背景、單一置中主體、無草地地板、無投影陰影、無多餘雜物。
   - 拿到原圖後，**立刻執行** `pipeline/process_art.py` 完成自動去背、邊緣裁切、最佳化尺寸，並自動寫入 `assets/sprites/<id>.png` 與更新 `assets/manifest.json`。
3. **歷史考據備註**：
   - 1620 年代西拉雅人不善遠洋大船，水上探索載具一律以**「台灣淺海竹筏」**為主（取代木板小舟或遠洋帆船）。
4. **交付檢查**：
   - 確認生成的 PNG 為透明背景（RGBA）、無殘留白邊或紙紋雜點、鋼筆線條清晰完整，且 `assets/manifest.json` 中已正確登記 `src`、`anchorX`、`anchorY`、`displayW`。
