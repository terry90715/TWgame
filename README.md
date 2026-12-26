# 《麻豆社 1620s》Antigravity 5 角色遊戲製作工作室

這是一套專為 **Antigravity（含 Antigravity Mobile）＋ GitHub Pages** 設計的「單一窗口、多角色分工」遊戲開發系統。
你只需要在 Antigravity 對話框（手機或電腦皆可）下指令，系統就會自動依角色分工完成**史料考據 → 美術生圖與切圖 → 程式修改 → 瀏覽器自動截圖驗收 → 部署上線**。

---

## 快速啟動（只需做一次，約 3 分鐘）

### 步驟 1：建立 GitHub 倉庫並上傳本包
1. 在 GitHub 建立一個新倉庫（例如 `madou-1620s`）。
2. 將本啟動包解壓縮後的所有檔案（**請注意包含隱藏資料夾 `.agents/` 與 `.github/`**）上傳並 Push 到 `main` 分支。
3. 進入倉庫 **Settings → Pages → Build and deployment → Source**，選擇 **GitHub Actions**。
   - 推送完成後約 1 分鐘，你的試玩網址就會上線：`https://<你的帳號>.github.io/madou-1620s/`

### 步驟 2：設定 Gemini API Key（供自動生圖腳本使用）
1. 前往 Google AI Studio 取得 `GEMINI_API_KEY`（若有 Google AI Pro，可於 Google Cloud 綁定並使用每月附贈的 $10 美元抵免額）。
2. 在 Antigravity 工作區環境變數（或本地 `.env` 檔）中設定：
   ```bash
   export GEMINI_API_KEY="你的_API_KEY"
   ```
3. 安裝美術管線所需的 Python 套件（Antigravity 執行時亦可自動安裝）：
   ```bash
   pip install -r pipeline/requirements.txt
   ```

### 步驟 3：在 Antigravity Mobile 開始下指令
在 Antigravity 開啟這個 GitHub 倉庫，之後就能在手機單一窗口使用以下三種模式：

* **純討論與考據（不動程式）**：
  > `/discuss` 我想把西拉雅的「鳥占」跟「颱風草」魔改成遊戲裡的隨機事件，給點方案。
* **一條龍新增美術（生圖 → 去背裁切 → 進網頁）**：
  > `/add-art` 新增「田寮（field_hut）」建築：2.5D 開羅風高架竹茅棚，建於田畔供農忙休憩，花費 60 鹿皮。
* **修改玩法並瀏覽器自動驗收上線**：
  > `/build-and-qa` 幫我把剛剛定案的「鳥占」事件寫進 data/events.json 並實裝進遊戲畫面，測試完推上線。

---

## 系統目錄說明

| 路徑 | 用途 |
| :--- | :--- |
| `.agents/rules/` | 5 個代理角色的職責、權限邊界與嚴格禁止清單 |
| `.agents/workflows/` | 三大標準工作流（`discuss`、`add-art`、`build-and-qa`） |
| `pipeline/` | 自動呼叫生圖 (`generate_art.py`)、單圖去背裁切 (`process_art.py`) 與多格拼盤切圖 (`slice_sheet.py`) |
| `soul/` | 遊戲靈魂庫（世界觀、西拉雅文化轉譯、核心玩法、鎖定色票） |
| `references/` | 1620 年代西拉雅、倒風內海與麻豆社事件史料庫 |
| `data/` | 遊戲世界、地標與田野辭典資料（JSON 驅動） |
| `assets/` | 基準風格圖、裁切後正式 PNG 精靈圖與 `manifest.json` |
| `.github/workflows/deploy.yml` | 推送後自動部署至 GitHub Pages |

### 多格拼盤切圖一行用法（`pipeline/slice_sheet.py`）
```bash
python3 pipeline/slice_sheet.py --input assets/raw/dict_sheet_1.png --cols 3 --rows 2 --mode grid --category icon --ids dict_zadu,dict_gourd,dict_typhoon_grass,dict_salt_deer_trade,dict_saguyi,dict_douzou
```
（會自動去背、保留安全邊距、輸出至 `assets/sprites/<id>.png`、更新 `assets/manifest.json`，並產出 `assets/raw/<原檔名>_preview.png` 棋盤格目檢預覽圖。）
