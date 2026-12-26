---
description: 純討論與史料考據模式（不修改任何程式碼或美術檔）
---

# 工作流：/discuss

1. 由 `00-orchestrator` 接收使用者想法，委派給 `01-lore-designer`。
2. `01-lore-designer` 讀取 `references/` 下的相關史料與 `soul/` 的現有設計。
3. 依據「七分史實、三分魔改」原則，提供 2～3 個具體可實裝的遊戲化方案（含數值、建築相性或事件分支）。
4. **嚴格禁止在此階段修改 `index.html`、`src/` 或 `assets/`**。
5. 結尾詢問使用者是否定案，或想調整哪個細節；待使用者確認後再執行 `/add-art` 或 `/build-and-qa`。
