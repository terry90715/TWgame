---
description: 一條龍新增或替換台灣田野手繪筆記風美術（呼叫 Gemini 生圖 → 去背裁切 → 更新 manifest → 接進遊戲 → 瀏覽器驗收）
---

# 工作流：/add-art

當使用者要求新增建築、角色、載具、動物或重畫現有素材時，依序執行：

1. **確認規格**（`02-art-director`）：
   - 決定物件英文 ID（例如 `bamboo_raft`）、分類（`building`、`character` 或 `vehicle`）、建議顯示寬度 `displayW` 與錨點 `anchorY`。
2. **呼叫 Gemini 生圖**（`02-art-director`）：
   - 執行：
     ```bash
     python3 pipeline/generate_art.py --id <物件ID> --category <building|character|vehicle> --prompt "<詳細英文手繪描述>"
     ```
   - 確認產出原圖位於 `assets/raw/<物件ID>.png`。
3. **自動去背、裁切與登記清單**（`02-art-director`）：
   - 執行：
     ```bash
     python3 pipeline/process_art.py --input assets/raw/<物件ID>.png --id <物件ID> --category <building|character> --display-w <寬度>
     ```
   - 確認 `assets/sprites/<物件ID>.png` 已產生且 `assets/manifest.json` 已更新。
4. **接入遊戲程式**（`03-game-dev`）：
   - 若為新建築／新角色，更新 `index.html` 的建造選單、目錄數值或生成邏輯，確保直接從 `assets/manifest.json` 載入。
5. **瀏覽器自動驗收與部署**（`04-qa-tester`）：
   - 執行 `/build-and-qa` 流程，確認新美術實際出現在遊戲畫面中、比例正確、無報錯後截圖回報並 Push 上線。
