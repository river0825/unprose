# Using Unprose from your AI agent

Unprose exposes the canvas to agents as an MCP server (`unprose`, stdio) plus a CLI (`awd`). The MCP
server needs a running canvas server; start one first:

```bash
git clone <this repo> unprose && cd unprose
node scripts/canvas.mjs   # http://localhost:4400; boards in ~/.awd/boards (AWD_BOARDS_DIR moves them)
# the published repository and plugin ship a bundled runtime in dist/ — no npm install or build needed;
# in a dev checkout without dist/, run `npm install && npm run build` first
```

Below, `<unprose>` is the absolute path of that checkout.

## Claude Code

**As a plugin** (skill + MCP server). This repository is also a plugin marketplace
(`.claude-plugin/marketplace.json`):

```bash
claude plugin marketplace add river0825/unprose
claude plugin install unprose@unprose
```

Inside Claude Code the same is `/plugin marketplace add river0825/unprose`, then `/plugin install unprose@unprose` (one at a
time), then `/reload-plugins`.

The plugin declares its MCP server in `.claude-plugin/plugin.json` (`mcpServers`): `node
${CLAUDE_PLUGIN_ROOT}/scripts/mcp.mjs`, which runs the bundled server in `dist/` — nothing to install or build.
Two plugin options (`/config`, or the dialog when the plugin is enabled) reach it as `${user_config.*}`:
`canvas_url` (default `http://localhost:4400`; a remote address or a board link works) and `canvas_autostart`
(default on). The environment variables `AWD_CANVAS_URL` / `AWD_CANVAS_AUTOSTART` still work for the hook. The plugin also starts the canvas for you (see **Updates** below);
to start it by hand: `node <plugin dir>/scripts/canvas.mjs`.

### Updates: the plugin keeps itself runnable

**Updating from a terminal** (`claude plugin update unprose@unprose`, no session running): Claude Code has no
post-update hook, so the canvas follows the update itself. A canvas running from the plugin reads Claude Code's
install record (`~/.claude/plugins/installed_plugins.json`, or under `$CLAUDE_CONFIG_DIR`) every 10 s; when a newer
version of this plugin is installed it restarts on it — the same port handoff as the Upgrade button, the same
options (`--dir` …), open pages reconnect; if the new server does not come up, the old one keeps serving and that
version is not retried. `UNPROSE_FOLLOW_INSTALLED_MS` changes the interval (`0` turns it off). A canvas older than
0.6.3 does not follow yet: restart it once (a new session, `/reload-plugins`, or `node <plugin>/scripts/ensure.mjs`).

Claude Code copies each plugin version into its own folder and has no post-update hook, so the plugin checks
at the start of every session (`hooks/hooks.json` → `scripts/ensure.mjs`; the MCP server runs the same check
when it starts):

1. **Runtime** — the plugin's `dist/`, else this version's copy in `${CLAUDE_PLUGIN_DATA}/runtime/<version>/`,
   else it downloads `unprose-runtime-v<version>.tgz` from the GitHub release (checked against its `.sha256`)
   into that folder. In a dev checkout it runs `npm run build` instead. If nothing works it prints the fix.
2. **Canvas** (only when `AWD_CANVAS_URL` is local — `localhost` / `127.0.0.1`, default `:4400`):
   - nothing answers → starts one (boards in `$AWD_BOARDS_DIR`, else `~/.awd/boards`) and records it in
     `${CLAUDE_PLUGIN_DATA}/canvas.json`, which survives updates;
   - the canvas it started runs another version → stops it and starts the new one (the old version folder is
     deleted by Claude Code 14 days after an update, which would otherwise break it);
   - a canvas started by hand from the plugin (e.g. an agent ran `node <plugin>/scripts/canvas.mjs`) runs
     another version → the same: stopped and started from the new version, keeping its options (`--dir` …).
     It is recognised by its command line: a `canvas.mjs` in one of the plugin's version folders in the plugin
     cache, or in the data dir's runtime copies;
   - any other canvas you started yourself (a checkout, another folder) is never touched — you get one line:
     "a canvas vX is already running … not started by the plugin; restart it to get vY".
   `/reload-plugins` does not run the SessionStart hook, but it restarts the MCP server, which runs this check.
   A remote canvas is never started or stopped; you only get a note if its version differs.
   The PNG rasterizer for `canvas_snapshot` is not part of the runtime: the canvas downloads it later, on the first
   PNG request, into `${CLAUDE_PLUGIN_DATA}/native/resvg/<version>/` (checked against the lockfile's sha512; see
   docs/canvas.md "Seeing the board").
3. The `canvas_autostart` option (or `AWD_CANVAS_AUTOSTART=0`) turns step 2 off (you start the canvas yourself). The hook prints at most a few
   short lines, and nothing when all is well. Its log: `${CLAUDE_PLUGIN_DATA}/canvas.log`.

**As an MCP server** (no plugin): register it once for all your projects with `--scope user`. Without it Claude Code
keeps the server for the folder you ran the command in, and other projects do not see it. The `/unprose:` commands come
only with the plugin. (The public repository ships no root
`.mcp.json` — a plugin's root `.mcp.json` is loaded too, and one with `${CLAUDE_PLUGIN_ROOT:-.}` resolved to
the user's project, so the MCP server never started.)

```bash
claude mcp add --scope user unprose -e AWD_CANVAS_URL=http://localhost:4400 -- node <unprose>/scripts/mcp.mjs
```

### A canvas that is not on localhost

Run the canvas anywhere (a tunnel, a server, another machine) and point the agent at it with
`AWD_CANVAS_URL`, e.g. `https://canvas.example.com`. A board link (`https://canvas.example.com/b/<id>`)
also works: the MCP server takes the origin from it. On startup the MCP server checks
`GET <url>/api/boards`; if that fails it exits with `unprose MCP: cannot reach <url> (<reason>). Start
the canvas (npm start) or set AWD_CANVAS_URL` — in Claude Code that shows up in `/mcp` as a failed
server with this message.

A canvas elsewhere wants credentials (docs/canvas.md → [Remote agents](canvas.md#remote-agents)). Without
`UNPROSE_TOKEN` the MCP server asks for a **pairing code** by itself: every tool result says *"Ask the person to
type the code ABCD-EFGH on the canvas"* until the person types it there (the notification on any open page, or
**Connected agents → Enter a code**), then it keeps the token in `~/.awd/tokens.json` for next time. That one token
serves every tool — the canvas tools, `design_draw` and the other design tools, and the `awd` CLI (`awd design draw
--canvas …`, `awd graph --canvas`, `awd boards move`), which read the same file; nothing else to pass. Or make a
token on the canvas page **Connected agents** and pass it:

```bash
claude mcp add --scope user unprose -e AWD_CANVAS_URL=https://canvas.example.com -e UNPROSE_TOKEN=unp_… -- node <unprose>/scripts/mcp.mjs
```

A token has its own name, the one you gave it on that page. Without a token, `UNPROSE_AGENT_NAME=claude-laptop` names
your agent: its changes read `[7 claude-laptop] …` in the change feed (also for a local canvas). Without that, a pairing
names the token `<client>-<short host>` (e.g. `codex-acme-robins-mbp`). Every agent is mentioned by its handle — its
name as one word (`@claude-laptop`); `canvas_context` lists them. Simpler for a canvas elsewhere: connect to its own
MCP endpoint, next section.

### Behind Cloudflare: send a User-Agent

Most tunnels (cloudflared) put Cloudflare in front of the canvas. Cloudflare answers requests that carry no
`User-Agent`, or a script's default one — Python's `Python-urllib/3.x`, also `python-requests`, `curl`, `Go-http-client`
in some configurations — with **HTTP 403** before they reach the canvas, so the agent sees a 403 that the canvas never
sent. Every Unprose client sends `User-Agent: unprose/<version> (<component>)` (the MCP servers, the `awd` CLI, the
plugin's scripts). **Scripts of your own must set one too**:

```python
urllib.request.Request(url, headers={"User-Agent": "my-agent/1.0", "Authorization": f"Bearer {token}"})
```

```bash
curl -A "my-agent/1.0" -H "Authorization: Bearer $UNPROSE_TOKEN" https://canvas.example.com/api/boards
```

A 403 whose body is an HTML page (not the canvas's JSON `{ "error": … }`) came from Cloudflare; the canvas's own `401`
mentions the User-Agent when a request had none or a script's default one.

## Remote agents: another machine or the cloud

The canvas serves MCP itself at **`https://<canvas>/mcp`** (Streamable HTTP). Nothing to install on the agent's
side. Two ways in:

- **OAuth (approve on connect)** — for clients that open a browser (claude.ai, Claude Code, ChatGPT …): the browser
  shows *"<client> wants to connect"* and a **pairing code**; every open canvas page shows the same request with a
  box for the code — choose the boards it may use, type the code and press **Allow** (a page opened on the canvas
  machine, `http://localhost:4400`, needs no code). The agent then appears in **Connected agents**, where you can change its access or revoke it.
- **A token** — for clients that can send a header: canvas → **Connected agents** (the *Agents* link on the board
  list, `http://localhost:4400/agents`) → **New token**: a name, read or read-and-draw, optionally only some
  projects or boards. The page shows the token once, with the lines below filled in. **Change access** on its row
  later switches read ↔ read-and-draw and the projects / boards in place (logged), without a new token.

Tokens are made, changed and revoked only on a page that may manage agents: one opened on the canvas machine — or
through `ssh -L 4400:localhost:4400 <canvas host>` from your computer — or a browser session given manage rights
(*Request manage rights* on the Connected agents page shows a code; the canvas machine, or a browser that already
manages agents, allows it). A page through the tunnel without the right says so next to the disabled buttons.

Set `UNPROSE_PUBLIC_URL=https://<canvas>` on the canvas so the page's setup lines use the tunnel address.

### Claude Code (another machine)

```bash
claude mcp add --scope user --transport http unprose https://canvas.example.com/mcp
```

then `/mcp` in Claude Code → **unprose → Authenticate**: the browser opens the canvas's connect page with a code;
type it on the canvas (or click Allow on a page on the canvas machine). With a token instead:

```bash
claude mcp add --scope user --transport http unprose https://canvas.example.com/mcp --header "Authorization: Bearer unp_…"
```

### claude.ai (custom connector)

Settings → Connectors → **Add custom connector** → URL `https://canvas.example.com/mcp` → **Connect**. The connect
page shows the code; approve it on the canvas. Works in Claude Desktop and Claude mobile once added.

### ChatGPT (connector)

Settings → Connectors → (developer mode) **Create** → MCP server URL `https://canvas.example.com/mcp`,
authentication **OAuth** → approve with the code as above.

### Codex

`~/.codex/config.toml`:

```toml
[mcp_servers.unprose]
url = "https://canvas.example.com/mcp"
bearer_token_env_var = "UNPROSE_TOKEN"   # export UNPROSE_TOKEN=unp_… (a token from Connected agents)
tool_timeout_sec = 1900                  # let canvas_wait block up to 30 min (Codex's default is 60 s)
```

Or the stdio server with `AWD_CANVAS_URL` (previous section), which pairs with a code by itself.

### Cursor and other clients

```json
{ "mcpServers": { "unprose": { "url": "https://canvas.example.com/mcp", "headers": { "Authorization": "Bearer unp_…" } } } }
```

A client that supports MCP OAuth can leave the header out and approve on connect. A headless agent without a
browser can use the device flow: `POST https://canvas.example.com/device_authorization` with `client_name=<name>`,
show the person the `user_code`, poll `POST /token` (`grant_type=urn:ietf:params:oauth:grant-type:device_code`).

### What is different remotely

The canvas cannot read the agent's files, so `design_lint` / `design_draw` / `design_propose_stories` take the
file's text (`content`) and its name (`name`, e.g. `checkout.es.yaml`); the agent keeps the file as the truth.
Boards are not opened in a browser on the canvas machine — the tools return the link to give the person.
`design_egon` and workflow files (`awd graph`) need the local tools.

**Changing files you do not have — propose.** A remote agent cannot write the repo behind a board (a workflow's yaml,
its agents and scripts, the design files the person drew from their machine). It reads them from the board and
proposes a change:

```
canvas_files { id }                              → each file with its base sha-1
canvas_files { id, path: "workflow.yaml" }       → the exact text
canvas_propose_edit { id, file: "workflow.yaml", base: "<sha-1>", diff: "<unified diff>" | newText: "…",
                      note: "why", wires?: [{ from: "review", to: "build", event: "review.changes" }] }
canvas_wait { id, since }                        → the person's answer in the thread
```

The proposal shows in the board's Chat with the diff and your name; the agent that has the files (studio's session on
the canvas machine, or the person's own Claude Code) applies it after the person agrees, and says so in the thread. A
`409` means the file was redrawn since you read it — read it again and redo the edit. Proposals need a token with the
*read and draw* scope. Details: [canvas.md → Proposals and saving](canvas.md#proposals-and-saving).

## Two machines, one board

A worked example of several agents on one board ([canvas.md → Several agents on one board](canvas.md#several-agents-on-one-board)).

- **Machine A** runs the canvas (`http://localhost:4400`, reachable from B as `https://canvas.example.com` through a
  tunnel) and Claude Code with the unprose plugin — maybe studio too.
- **Machine B** has Codex and the files: `~/src/team-notes` (a git repo with `design/*.yaml` and the meeting
  notes). Codex took the notes of a meeting and should draw the diagrams and discuss them with you — machine A's
  Claude has neither the meeting nor the files.

**1. Give Codex a name (machine B).** Pick a short one: `codex-b`.

```toml
# ~/.codex/config.toml — the stdio server, which pairs with a code by itself
[mcp_servers.unprose]
command = "node"
args = ["/path/to/unprose/scripts/mcp.mjs"]
env = { AWD_CANVAS_URL = "https://canvas.example.com", UNPROSE_AGENT_NAME = "codex-b", UNPROSE_APPLY_COMMIT = "1", UNPROSE_APPLY_PUSH = "1" }
```

The first canvas tool call says *"Ask the person to type the code ABCD-EFGH on the canvas"*; type it on any canvas
page (or **Connected agents → Enter a code**). The token is called `codex-b` (without `UNPROSE_AGENT_NAME` it would be
`codex-<short host>` — rename it on **Connected agents → Rename**); people mention it as `@codex-b`. Every tool and the
`awd` CLI on machine B use the same saved token for that canvas, so `design_draw` and `awd design draw` are signed
`codex-b` too. (Or make a token named `codex-b` on Connected
agents at machine A and set `UNPROSE_TOKEN` on B.)

**2. Codex draws from its repo (machine B).**

```bash
cd ~/src/team-notes
awd design lint design/signup.es.yaml
awd design draw design/signup.es.yaml   --board "title:Meeting 2026-10-02" --canvas https://canvas.example.com
awd design draw design/scope.story-map.yaml --board "title:Meeting 2026-10-02" --canvas https://canvas.example.com
```

The board is new, so it is **answered by codex-b** (a second draw with the same title finds it — in the project, the
personal space or anywhere codex-b can see — rather than making another), and every frame records its **holder**: *Files: team-notes ·
held by codex-b · drawn just now*, with the git remote (machine A's own pages also see *on mbp-b (…/src/team-notes)*).

**3. Codex writes the context** — what the meeting decided and where the notes are — so any agent that picks the
board up knows: `canvas_context { id, text: "Meeting 2026-10-02 (River, Codex): signup flow. Decided: no e-mail
confirmation in release 1. Notes: docs/meetings/2026-10-02.md in team-notes" }`. It shows at the top of the
board's side panel, in `canvas_read_board`, at the top of `canvas_wait` and of studio's briefs.

**4. Discuss.** Codex waits: `canvas_wait { id, since }`. Your comments go to codex-b (the header says *Answered by:
codex-b*; when Codex is not waiting, *"codex-b is away — your comments wait for it"*). Machine A's Claude (and studio)
are not woken by them: its `canvas_wait` says *"N change(s) on this board were for another agent"*.
Want Claude's view on one thing? Write **`@claude-a`** (or `@studio`) in that comment: that thread goes to Claude,
replies included. Agents can ask each other the same way — `canvas_ask { id, agent: "claude-a", question }` — and
pause after 6 messages in a row without you.

**5. Saving.** You edit a frame's text in the source dialog (or another agent proposes with `canvas_propose_edit`):
the proposal goes to **codex-b**, the holder. It explains it in the thread; after **you** agree, Codex applies it to
`~/src/team-notes/design/signup.es.yaml`, lints and redraws with `--applied <thread id>` — the thread gets
*"Applied to design/signup.es.yaml — committed 3e81cda and pushed"* (because machine B set `UNPROSE_APPLY_COMMIT=1`
and `UNPROSE_APPLY_PUSH=1`). Machine A runs `git pull` in its clone of team-notes when it wants the files.

**6. Handing the board over.** Later Claude on machine A (it reads the product's code) should lead instead: open the
board panel → **Hand over files**, pick *claude-a* and the diagrams. Codex settles its open proposals, redraws what
changed and answers `canvas_handover({ ready: true })`; Claude accepts (`canvas_handover({ accept: true })`), writes
the files from `canvas_files` into its repo and redraws once from its copy. From then on the frames say *held by
claude-a (handed over from codex-b)*, proposals go to Claude, *Answered by* is claude-a, and Codex proposes — its
redraw is refused. If Codex is gone, **Hand over anyway** marks the files ready for it (docs/canvas.md → Handing over
the files).

Notes: a person on machine A may change *Answered by* back to studio at any time (logged). A read-only token can read
the board and the context but not change them. Names are how routing works — rename an agent rather than making a
second token for it.

## Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.unprose]
command = "node"
args = ["<unprose>/scripts/mcp.mjs"]
env = { AWD_CANVAS_URL = "http://localhost:4400" }
tool_timeout_sec = 1900   # canvas_wait may block up to 30 min; Codex's default (60 s) cuts it short
```

Codex reads `AGENTS.md` for project instructions; copy or link this repository's `AGENTS.md` into the
project you are designing, or reference it from that project's own `AGENTS.md`.

## Any other MCP client

Stdio server: command `node`, args `["<unprose>/scripts/mcp.mjs"]`, environment
`AWD_CANVAS_URL=http://localhost:4400`. The generic JSON form most clients accept:

```json
{ "mcpServers": { "unprose": { "command": "node", "args": ["<unprose>/scripts/mcp.mjs"], "env": { "AWD_CANVAS_URL": "http://localhost:4400" } } } }
```

Agents without MCP can still use the CLI (`node <unprose>/scripts/awd.mjs design …`) and the
canvas HTTP API (`docs/canvas.md`).

## Waiting cheaply: long waits, client timeouts

Every time `canvas_wait` returns, the agent's model re-reads the conversation — that is what an idle watcher costs.
So wait long (`timeoutSec` defaults to 300, up to 1800 = 30 min), never poll, and on a busy board pass
`untilMention: true` to wake only when you are `@mentioned` (or a proposal touches your files). A wait with nothing
for you returns one line: `nothing new on b_x (seq 93) — wait again with since: 93`. For always-on watching use studio
on the canvas machine: it costs no model tokens while idle ([canvas.md → Watching cheaply](canvas.md#watching-cheaply)).

Your MCP client must let the call run that long:

- **Claude Code**: `MCP_TOOL_TIMEOUT` (milliseconds) — unset, it is about 28 hours, so nothing to do for stdio. Over
  HTTP (the remote `/mcp`) the idle limit `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` (default 5 min) may end a quiet call
  first; keep `timeoutSec` ≤ 240 there or raise it.
- **Codex**: `tool_timeout_sec` in the server's `[mcp_servers.unprose]` table (seconds, default 60) — set 1900.
- **Others**: their per-request timeout (the MCP SDK's default is 60 s).

If the client gives up first, nothing breaks: the canvas sees the request close, stops showing "agent is watching",
and you call `canvas_wait` again with the same `since`.

## Tips: read big boards, see what you drew

A board with a few hundred items and a long history does not fit in one answer. Every reading tool stops at 40 000
characters by default (`maxChars` up to 200 000) and says how to get the next page. Do not save the answer to a file
and grep it; ask for less:

```
canvas_read_board { id, format: "summary" }                 → per diagram frame: what is in it, open threads, its key
canvas_read_board { id, frame: "checkout-es" }              → the outline of one diagram
canvas_read_board { id, types: ["comment"] }                → only the threads, each under the item it is about
canvas_read_board { id, text: "refund" }                    → items whose text contains "refund"
canvas_read_board { id, format: "json", frame: "checkout-kanban", fields: ["id","text","parent","x","y","w","h"] }
canvas_read_board { id, …, cursor: "56:134" }               → the next page, as the previous answer said
canvas_diff { id, since, author: "all", summary: true }     → counts by who × kind × frame, then the last lines
canvas_diff { id, since, from: ["person"], kinds: ["comment"] }
canvas_wait { id, since, frame: "checkout-es", kinds: ["comment"] }   → wake only for comments in that diagram
```

**Look before you ask the person to look.** After you draw or redraw by hand (`canvas_apply`, `canvas_add_items`):

- `canvas_snapshot { id, frame: "<key>" }` is a picture of the frame as the page draws it: a PNG image, else the SVG
  text with the reason. A checkout has resvg from npm; the plugin downloads this platform's prebuilt resvg native
  (~2 MB, pinned version + sha512 from the lockfile) once, on the first PNG request, into
  `${CLAUDE_PLUGIN_DATA}/native/resvg/<version>/` (`UNPROSE_SNAPSHOT_PNG=never-download` keeps it off the network,
  `0` turns PNG off — docs/canvas.md "Seeing the board"). Check the sizes, the overlaps and the text that does not fit.
- `canvas_check_layout { id, frame: "<key>" }` gives the same problems in words, each with a fix:
  - stickies far larger than the template's 160×110 (do not scale them up to fill space);
  - text cut off in its box;
  - items outside their frame or off their lane;
  - kanban cards whose stored x / y is not where they show (cards stack in their column in the order of their y).

**Let another agent in from the canvas machine.** When the person says "let codex-b in, the code is ABCD-EFGH", the
agent on the canvas machine calls `canvas_approve { code: "ABCD-EFGH", board: "<the board you work on>" }`. It
approves only from the local stdio server, logs the approval on that board, and never accepts a code read on a board
or from another agent ([canvas.md → Who may approve and manage](canvas.md#who-may-approve-and-manage)).

## Not verified yet

- Plugin configs use plain `${CLAUDE_PLUGIN_ROOT}` / `${user_config.KEY}` only — Claude Code substitutes
  `${NAME}` in MCP `command` / `args` / `env` and hook commands, not shell forms like `${VAR:-default}`
  (the export refuses them). `claude plugin validate` passes on the exported tree.
- The Codex `config.toml` table shape (`[mcp_servers.<name>]` with `command` / `args` / `env`, and `url` +
  `bearer_token_env_var` for a remote server) is the documented form at the time of writing; check your Codex
  version's docs if it rejects it.
- Remote MCP: the OAuth flow was tested end to end with the MCP SDK's own client (what Claude Code uses) through a
  tunnel-like proxy, and the device flow with the stdio server. The claude.ai, ChatGPT and Cursor steps follow their
  documented connector setup and were not run against a live canvas here.
