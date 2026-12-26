---
description: 實作玩法與企劃變更 → 瀏覽器自動實測截圖 → 推送 GitHub Pages 部署
---

# 工作流：/build-and-qa

1. **更新靈魂與資料**（`01-lore-designer`）：
   - 若有新事件、文案或玩法規則，先更新 `soul/gameplay.md` 與 `data/events.json`。
2. **前端實作**（`03-game-dev`）：
   - 依照 `03-game-dev.md` 規範修改 `index.html` 或 `src/`，嚴格遵守禁止清單。
3. **瀏覽器自動驗收**（`04-qa-tester`）：
   - 啟動本地伺服器：`python3 -m http.server 8080`
   - 使用內建瀏覽器開啟 `http://localhost:8080`，設定視口為手機直立（390×844）。
   - 檢查 Console 無錯誤、所有圖片載入成功、操作建造與拖曳正常，並擷取畫面截圖。
   - 若測試失敗，立刻回報錯誤給 `03-game-dev` 修正並重測，直到全數通過。
4. **交付與部署**（`00-orchestrator`）：
   - 關閉本地伺服器。
   - 執行 `git add . && git commit -m "<清楚的中文變更說明>" && git push`。
   - 回報給使用者：本次變更摘要、QA 截圖，以及 GitHub Pages 試玩網址（提醒約 1 分鐘後生效，網址後可加 `?v=<時間戳>` 避開手機快取）。
