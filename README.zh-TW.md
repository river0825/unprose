# Unprose

**和你的 AI agent 在同一張 board 上討論設計，而不是來回貼一大段文字。**

[網站](https://river0825.github.io/unprose/zh-TW/) · [English](README.md) · 支援 Claude Code、Codex 和任何 MCP agent · Apache-2.0

![在 board 上針對某個項目提問，agent 在對話串回覆並更新圖](docs/images/demo.gif)

## 為什麼

- 長篇文字很難對齊：你沒辦法指著某一句說「就是這裡」。
- 在 board 上可以。選一個方塊、幾行檔案，或整張圖，直接問。
- Agent 負責修改 repo 裡的設計檔，要不要改由你決定。

## 5 分鐘試用

需要 **Node.js 20+**、**git**，以及 **Claude Code**（其他 agent 見下方）。不用 `npm install`，下載後就能直接執行。

**安裝 Claude Code plugin**（建議）。打開終端機，在哪個資料夾都可以，執行：

```bash
claude plugin marketplace add river0825/unprose
claude plugin install unprose@unprose
```

這樣就好了。在任何專案打開 Claude Code，照著下面的「第一次使用」做。Plugin 會幫你在 `http://localhost:4400` 啟動
canvas，並加入 `/unprose:` 指令。（已經在 Claude Code 裡？先輸入 `/plugin marketplace add river0825/unprose`，再輸入
`/plugin install unprose@unprose`，一次一行，最後執行 `/reload-plugins`。）

<details>
<summary><b>其他連接方式</b>（Claude Code 手動安裝、Codex、其他 MCP client）</summary>

- **Claude Code（手動安裝）**：clone Unprose、啟動 canvas，並讓它繼續跑著：
  ```bash
  git clone https://github.com/river0825/unprose && cd unprose
  node scripts/canvas.mjs       # board 會開在 http://localhost:4400（專案的 board 存在 <專案>/.unprose/boards）
  ```
  **在同一個 `unprose` 資料夾**打開第二個終端機，把 Claude Code 連上（`--scope user` 讓你的每個專案都能用）：
  ```bash
  claude mcp add --scope user unprose -e AWD_CANVAS_URL=http://localhost:4400 -- node "$PWD/scripts/mcp.mjs"
  ```
  `/unprose:` 開頭的指令只有 plugin 才有；手動安裝的話，直接問「Unprose 能做什麼？」。
- **Plugin 的細節**：裝好就能用，而且會自己維護：每次開始 session 時，它會確認執行檔存在（安裝的副本裡沒有時，會從 GitHub release
  下載這個版本的），並確認 `http://localhost:4400` 有 canvas 在跑——沒有就幫你啟動，**`/plugin` 更新後會用新版本
  重啟**。你從別處（例如原始碼 checkout）自己啟動的 canvas，或遠端的 canvas（`AWD_CANVAS_URL`）一律不動，版本不同時只會提示一行。
  不想自動啟動，在 `/config` 關掉 plugin 選項 `canvas_autostart`（或設 `AWD_CANVAS_AUTOSTART=0`）；要連到別的 canvas，設 `canvas_url` 選項。
- **Codex**：照上面 clone 並啟動 canvas，再加到 `~/.codex/config.toml`，並把 [AGENTS.md](AGENTS.md) 複製到你的專案：
  ```toml
  [mcp_servers.unprose]
  command = "node"
  args = ["/path/to/unprose/scripts/mcp.mjs"]
  env = { AWD_CANVAS_URL = "http://localhost:4400" }
  ```
- **任何 MCP client**：stdio server，指令 `node`，參數 `/path/to/unprose/scripts/mcp.mjs`，
  環境變數 `AWD_CANVAS_URL=http://localhost:4400`。

細節與注意事項：[docs/agents-setup.md](docs/agents-setup.md)。
要開發 Unprose 本身：`npm install && npm run build`，之後 `scripts/` 裡的啟動程式會改用你的 build。
</details>

## 第一次使用

**1. 請 agent 畫一張圖。**

> 在 Unprose 上畫一張我們註冊流程的 EventStorming。

Agent 會在你的 repo 寫出 `design/signup.es.yaml`，並畫到 board 上。

不知道從哪裡開始？裝了 plugin 的話，在 Claude Code 輸入 `/unprose:` 就會列出可用的指令：

| 指令 | 做什麼 |
|---|---|
| `/unprose:help` | Unprose 能做什麼，以及適合你專案的第一個指令 |
| `/unprose:eventstorm <主題>` | 為一個流程做 EventStorming |
| `/unprose:storymap` | 從 EventStorming 產生 story map，並切出第一個 release |
| `/unprose:kanban` | 把一個 release 的 stories 做成 kanban |
| `/unprose:wireframe <頁面>` | 畫一個頁面的 wireframe |
| `/unprose:mockup <畫面>` | 把一個畫面做成接近實際樣子的 UI，可以點著走 |
| `/unprose:domain-story <主題>` | 把一個流程講成 domain story |
| `/unprose:structure <主題>` | 有誰參與、各自負責什麼、彼此傳什麼 |
| `/unprose:critique` | 請 Domain Storytelling 審查者讀一則 domain story，只給建議、不改檔案 |
| `/unprose:review` | agent 回覆 board 上所有未回覆的留言 |

Codex 和其他 MCP agent 會以 MCP prompts 取得同樣的功能，或直接問「Unprose 能做什麼？」。

**2. 打開 board。** 到 <http://localhost:4400>，選 agent 建立的那張 board。
Event、command、system、policy 依時間由左到右排列。

![註冊流程的 EventStorming board](docs/images/step2-board.png)

**3. 針對一個項目提問。** 點選一個方塊，打開 **Chat** 分頁，輸入問題，按 **Ask AI**。

![選取「Send verification email」並在 Chat 分頁提問](docs/images/step3-comment.png)

**4. Agent 回覆並修改檔案。** 回答會出現在同一個對話串。討論定案後，agent 會更新
`design/signup.es.yaml`，board 隨之重畫。這裡它加上了 **Resend email**。

![Agent 在對話串的回覆，以及 board 上新增的「Resend email」command](docs/images/step4-reply.png)

每則訊息都會顯示目前狀態：**Sent**、**Seen by agent**、**Agent is working…** 或 **Needs you**。

![一個問題下方顯示「Agent is working…」](docs/images/receipts.png)

## 支援的圖

每張圖是 `design/` 裡的一個檔案。多張圖可以放在同一張 board，彼此連結。

| 圖 | 用來 | 檔案 | 預覽 |
|---|---|---|---|
| EventStorming | 一步步討論系統怎麼運作 | `design/<name>.es.yaml` | <img src="docs/images/thumb-es.png" width="260" alt="EventStorming"> |
| Story map | 決定先做什麼（release 切線） | `design/<name>.story-map.yaml` | <img src="docs/images/thumb-story-map.png" width="150" alt="Story map"> |
| Domain Storytelling | 用圖示句子講一個具體情境，可以一句一句重播（可與 [Egon.io](https://egon.io) 匯入／匯出） | `design/<name>.domain-story.yaml` | <img src="docs/images/thumb-domain-story.png" width="260" alt="Domain Storytelling"> |
| 結構圖（Structure） | 看有誰、有什麼參與，各自負責什麼，彼此傳什麼；卡片可以打開另一張圖 | `design/<name>.structure.yaml` | <img src="docs/images/thumb-structure.png" width="260" alt="結構圖"> |
| Kanban | 追蹤工作進度 | `design/<name>.kanban.yaml` | <img src="docs/images/thumb-kanban.png" width="260" alt="Kanban"> |
| Wireframe | 畫出畫面草稿 | `design/<name>.wireframe.yaml` | <img src="docs/images/thumb-wireframe.png" width="260" alt="Wireframe"> |
| UI mock | 呈現畫面實際會長什麼樣子：真的元件和文案、指定裝置尺寸、淺色或深色 | `design/<name>.ui.yaml` | <img src="site/assets/uimock.webp" width="260" alt="UI mock"> |
| User journey | 跟著一個 persona 走過各階段，記下情緒、痛點和機會 | `design/<name>.journey.yaml` | |
| Workflow | 描述一條可以執行的 agent 流程 | `<name>.workflow.yaml` | <img src="docs/images/thumb-workflow.png" width="260" alt="Workflow"> |

同一套概念的其他畫面：

| | |
|---|---|
| ![Inspector](docs/images/inspector.png) | ![提案中的連線修改](docs/images/wire-proposal.png) |
| **Inspector**：一個步驟的所有資訊：誰負責、prompt、有哪些結果。 | **提案**：拖動一條線；agent 會先和你討論，再修改檔案。 |

![有語法高亮、在第 13–15 行留言的原始檔視窗](docs/images/source-dialog.png)
**在任何幾行留言**，不論是檔案還是 prompt，都能在有語法高亮的大視窗裡進行。

Board 上還有：

- **註記（Annotation）** 說明一個項目是做什麼用的：項目上有編號圖釘，圖旁邊有同編號的卡片，內容存在設計檔裡。
  你也可以自己寫（右鍵 → **Annotate…**），它會先是草稿，由持有檔案的 agent 檢查後寫進檔案。[說明](docs/canvas.md#annotations)
- **TODO** 標出還要找別人確認的事（右鍵 → **Add TODO…**）。勾掉時寫下你問到的結果，agent 再判斷設計要不要改。
  [說明](docs/canvas.md#todos)
- **像原型一樣操作 UI mock（Play）**：在畫面之間點著走、在欄位裡打字、切換分頁。**Clickable** 會標出每個點擊通往哪裡。
  [說明](docs/diagrams.md#play)
- **重播 domain story**，一次一句（**Play story**）。[說明](docs/diagrams.md#replay)
- **大張的 board 也看得清楚**：收起一個 frame 的內容、手動折線，選擇要畫出哪些 trace、留言、註記和 TODO，
  還能把一個 frame 複製成圖片。

## 運作方式

```
  design/*.yaml  ──畫出──▶  board  ──你留言──▶  agent
        ▲                                         │
        └────────────── 修改檔案 ◀─────────────────┘
```

1. **檔案是唯一的真相。** Board 是從 repo 裡的檔案畫出來的，每次修改都是一般的 git diff。
2. **Agent 修改，你下指導棋。** 你提問、做決定，agent 負責動手。
3. **在 board 上的修改都是提案。** 拖動的線、改過的某幾行，都要等你同意。
4. **你的排版會保留。** 重畫時，你排好的位置不會被打亂。

## 名詞

| 名詞 | 意思 |
|---|---|
| **Board** | Canvas 上的一個頁面，可以放多張圖。 |
| **Diagram frame** | Board 上的一張圖，由一個檔案畫出來。 |
| **Trace** | 圖與圖之間的虛線連結，例如「這張 story 來自那個 command」。 |
| **Proposal（提案）** | 你在 board 上做的修改，還沒寫進檔案。 |
| **Annotation（註記）** | 有編號的說明，寫一個項目是做什麼用的。存在設計檔裡，不是對話串。 |
| **TODO** | 提醒自己要找別人確認的事，只存在 board 上。 |
| **Holder（持有者）** | 手上有某張圖的檔案的 agent。只有持有者能重畫那張圖，其他 agent 用提案。 |
| **Studio** | 選用功能。讓每張 board 有自己的 agent session，一般留言也會有人回覆。見 [docs/studio.md](docs/studio.md)。 |
| **herdr** | Studio 用來在 pane 中執行 agent session 的終端機工作區。[herdr.dev](https://herdr.dev) |
| **awd** | 命令列工具：`node scripts/awd.mjs design draw …`、`lint`、`run`、`studio`。 |

## 目前狀態

仍在早期，變動很快。目前可用：EventStorming、story map、domain story、結構圖、kanban、wireframe、UI mock、
user journey 和 workflow 都以檔案保存；可以針對項目、選取範圍、某幾行或整張 board 聊天；提案；註記與 TODO；
已讀狀態；Studio。
遠端與雲端 agent 經核准（配對碼或 token）即可連線；多個 agent 可以共用一張 board，並把檔案交接給另一個 agent。
接下來：更多種類的圖、Trello / Jira / Linear 同步、託管版本。

延伸閱讀（英文）：[diagrams](docs/diagrams.md) · [studio](docs/studio.md) · [canvas API](docs/canvas.md) ·
[workflow format](docs/workflow.md) · [architecture](docs/ARCHITECTURE.md)。

## 更新

canvas 左下角的版本號會提示有新版：出現 **update**，打開 release notes 就能看到新版內容和 **Upgrade** 按鈕。
Upgrade 會依你的安裝方式執行對應的指令（`claude plugin update unprose@unprose`、`git pull` 加 build，或下載新的
runtime），再用新版重新啟動 canvas，頁面會自動重新連線。只有在 canvas 所在的那台機器上開的頁面（`http://localhost…`）
才能按；透過 tunnel 開的頁面會改顯示要自己執行的指令。細節見 [docs/canvas.md → Updating](docs/canvas.md#updating)。

在終端機更新也可以：執行 `claude plugin update unprose@unprose` 之後，從 plugin 啟動的 canvas 大約十秒內會發現新版，
自動用新版重新啟動，port 和 board 都不變。

## 遠端 agent

在別台機器上的 agent，以及雲端 agent（claude.ai connector、ChatGPT、雲端 Codex / Claude Code），可以連到 canvas
自己的 MCP endpoint：`https://<你的 canvas>/mcp`——例如 `claude mcp add --scope user --transport http unprose https://canvas.example.com/mcp`，
或在 claude.ai 新增 custom connector 填這個網址。連線時，agent 那邊的瀏覽器會顯示一組一次性的**配對碼**，
所有開著的 canvas 頁面同時跳出「<agent> wants to connect」：輸入配對碼再按 **Allow** 即可（在 canvas 所在的機器上開的頁面，
直接按一下就行）。也可以在 **Connected agents** 頁面產生 token（唯讀或可讀寫、全部或部分專案）。每個 agent 的修改都會標上它的名字，
隨時可以撤銷。細節見 [docs/canvas.md → Remote agents](docs/canvas.md#remote-agents)，各家 client 的設定見
[docs/agents-setup.md](docs/agents-setup.md#remote-agents-another-machine-or-the-cloud)。

遠端 agent 碰不到你的檔案，所以它用**提案**：從 board 讀出背後的檔案（`canvas_files`），送出修改（`canvas_propose_edit`），
在 board 的 Chat 裡顯示成一段署名的 diff。你在討論串裡同意或拒絕；由手上有檔案的一方——canvas 所在機器上的 studio session，
或你自己的 Claude Code——套用、lint、測試、重畫。canvas 本身從不寫檔。細節見
[docs/canvas.md → Proposals and saving](docs/canvas.md#proposals-and-saving)。

**一塊 board、好幾個 agent。** 在 board 標頭的「Answered by」選誰來回答（某個 agent、studio，或任何 agent）；在留言裡寫
`@codex-b`，那串討論就只交給那個 agent；agent 之間也能用同樣方式互問，連續幾則都沒有你的回覆時會自動暫停。
側欄最上面的 **Context** 寫下這塊 board 在談什麼（會議、決定、筆記連結），每個接手的 agent 都會先讀到。每張圖都標出檔案在誰手上
（*Files: team-notes · held by codex-b*）；提案會交給那個 agent，你同意後由它套用，若它的機器有設定，還會自動 commit、push。
只有持有者能重畫那張圖；要換另一個 agent 主導，在 board 面板按 **Hand over files…**。
agent 名字建議取 `codex-b`、`claude-a` 這種。細節見 [docs/canvas.md → Several agents on one board](docs/canvas.md#several-agents-on-one-board)，
兩台機器的完整例子見 [docs/agents-setup.md](docs/agents-setup.md#two-machines-one-board)。

## 安全

在 canvas 自己那台機器上（`http://localhost…`）和以前一樣不用登入。從其他地方來的請求——tunnel、區網——都需要 token，
或用配對碼登入過的瀏覽器；token 只以雜湊存放在 `~/.awd/agents.json`。升級、註冊專案、搬移 board 仍然只能在那台機器上做。
已經透過 tunnel 使用 canvas？請看 [docs/canvas.md](docs/canvas.md#migrating-a-canvas-you-use-through-a-tunnel) 的遷移說明。

## 問題與建議

問題和建議都記在 [GitHub issues](https://github.com/river0825/unprose/issues/new/choose)（*Report a problem* 或
*Suggest a feature*）。在 canvas 上：鍵盤快捷鍵（`?`）、版本說明和 board 列表底下都有 **Report a problem · Suggest a
feature**，填一個簡短的表單後會在 GitHub 打開已填好版本的 issue；你在那裡檢查後自己送出——canvas 不會代你發任何東西。
issue 是公開的：別放 board 內容或其他私人資訊。agent 用 `unprose_feedback` 回報的內容在 **Connected agents** 頁，每則都有
*File on GitHub*。詳見 [docs/canvas.md → Feedback about Unprose](docs/canvas.md#feedback-about-unprose)。

## 授權

[Apache-2.0](LICENSE)
