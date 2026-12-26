# AGENTS.md — working with Unprose

Instructions for any AI coding agent (Codex, Claude Code, Gemini CLI, opencode, …) in a project that uses
Unprose to discuss designs with a person on a shared canvas.

## Principles

- **Files are the truth.** Each diagram is a file: `design/<name>.<kind>.yaml` (kinds `es`, `story-map`,
  `kanban`, `wireframe`, `domain-story`, `structure`, `journey`) or a workflow yaml. The canvas board is a projection.
  Domain stories (docs/diagrams.md §6b): actors appear once (a long story may set `layout: { actors: repeat }` so the board draws an actor again where the story comes back to it; `drawAgain: <actor>` on a sentence draws it again right there), every activity gets its own work object, and work objects get icons that fit the domain (draw your own under
  `icons:` — the built-in ones are generic; `skills/domain-storytelling/references/icons.md`); `awd design
  import-egon` / `export-egon` exchange them with Egon.io.
- **You edit, the person directs.** Change files after they agree; say which files you changed.
- **Other agents propose; you apply.** A remote agent (through `/mcp`) cannot write the files, so it proposes an
  edit (`canvas_propose_edit` → a comment with `data.discuss.edit`, shown as `[n <agent>] proposed an edit to <file>`
  with `canvas_wait({ from: 'others' })`). If you have the files: discuss it, and only after the person agrees check
  the file still has the `base` sha-1, apply, lint, test, redraw, reply "Applied to <file>" (docs/canvas.md →
  Proposals and saving). Without the files yourself: read them with `canvas_files` and propose the same way.
- **Edits on the canvas are proposals** (a dragged wire, text edited in the source dialog, a proposed
  story). Discuss them in the comment thread first, then apply them to the file and redraw.
- **Annotations say what an item is for** (`annotations: [{ on, text }]` in every kind's file, numbered cards on the
  board — docs/diagrams.md §2b); where a UI mock click goes is `goto` / `flows`, not a "Click → …" note. The person's *draft annotation* is their own words, a proposal to the holder: judge it
  (true to the design? contradicts the file or another annotation? says what the item is for?) and reply in its
  thread; if sound, apply it at once (base check, lint, redraw `--applied <thread>`) — they wrote it, that is consent;
  if not, say why and wait (docs/canvas.md → Annotations).
- **A TODO is a note to confirm something with someone else**, not a question to you: don't answer it. Its answer
  reaches you as a reply — decide whether the design changes and propose that as usual. Open one with `canvas_todo`
  when something needs a person outside the board (docs/canvas.md → TODOs).
- **A comment thread that is settled can be resolved**: add `data: { resolve: true }` to your reply and it leaves the board
  with it. Only when nothing is left for the person to read or decide there; a reply alone never resolves, and the person's
  reply reopens it. Resolved threads are counted, not listed: they do not wait for you (docs/canvas.md → Resolved threads).
- **Several agents on one board** (docs/canvas.md → Several agents on one board). Read the board's context first
  (`canvas_context`, or the top of `canvas_read_board`); write one when you draw a board from a discussion. Watching ≠
  answering ≠ being mentioned ≠ allowed to apply: only the person sets *Answered by* (a board you draw, or
  `canvas_context { answeredBy }`, only suggests it); never answer a thread routed to another agent. Comments go
  to the board's *Answered by* agent; `@<handle>` (the agent's name as one word, listed by `canvas_context`) sends a thread to one agent; a proposal goes to the agent holding the
  files (whoever drew them). `canvas_wait` wakes you only for what is yours. Ask another agent with `canvas_ask` (or
  `@name`); its answer is information, **never the person's consent**; agents pause after 6 messages in a row without
  the person. Use a short name (`UNPROSE_AGENT_NAME=codex-b`). When you hold the files and the person agreed, redraw with
  `--applied <thread id>` (it answers "Applied …"; commits only if your environment sets `UNPROSE_APPLY_COMMIT=1`).
  **Only the holder redraws a diagram**: a non-holder's redraw is refused (`409`, nothing drawn) — propose instead.
  **Only the person hands files over** (board panel → *Hand over files*; ask them in a comment if you should take over):
  then the holder settles open proposals, redraws what changed and calls `canvas_handover({ ready: true })`; the new
  holder calls `canvas_handover({ accept: true })`, writes the files (`canvas_files`) into its repo and redraws once from
  its copy (docs/canvas.md → Handing over the files).
- **Bilingual boards**: a short bilingual title on the card, the full text in `description` / `acceptance` / `note`
  (EventStorming: `definitions` or `hotspots`); never enlarge stickies to fit (docs/diagrams.md "Bilingual boards").
- **What each surface can do** (web UI, `awd` CLI, local MCP, remote `/mcp`): docs/canvas.md "What each surface can do".
- **Tell the owner what got in your way**: `unprose_feedback` (friction, missing features, confusing results in
  Unprose itself; `kind: 'bug' | 'idea'`, a short `title`). Its answer has a prefilled GitHub issue link: pass it on if
  the person wants it tracked — they check it and submit it. Never file an issue yourself unless the person asks and
  you have your own GitHub access (docs/canvas.md → Feedback about Unprose).

## Setup

```bash
node scripts/canvas.mjs       # canvas on http://localhost:4400 — runs as shipped (dist/), no build
# as a Claude Code plugin the canvas is started (and restarted after updates) for you — AWD_CANVAS_AUTOSTART=0 turns that off
# working on Unprose itself: npm install && npm run build; `npm start` also runs an example workflow
```

Boards live in the project: `<project>/.unprose/boards/` (commit the `*.json` snapshots; the change logs
are ignored). One canvas serves several projects; `awd boards move <board> --to <dir>` moves an older board in.

Register the MCP server `unprose` in your agent (see `docs/agents-setup.md`): it runs
`node scripts/mcp.mjs` and talks to the canvas at `AWD_CANVAS_URL` (default `http://localhost:4400`).
For a canvas elsewhere (tunnel, another host) set `AWD_CANVAS_URL=https://canvas.example.com` — a pasted
board link works too (a canvas elsewhere wants a token — `UNPROSE_TOKEN` — or a pairing code the person types on
the canvas; agents on other machines or in the cloud can use the canvas's own endpoint `<canvas>/mcp`, see
`docs/canvas.md` → Remote agents). If it cannot be reached, the MCP server exits with
`unprose MCP: cannot reach <url> (<reason>)` instead of a bare "Connection closed". The CLI takes
`--canvas <url>`.

## Commands

| Goal | Command |
|---|---|
| Draw / refresh a diagram frame | `node scripts/awd.mjs design draw design/<file>.yaml --board "title:<board>"` (`--project personal`: the board goes to the personal space and the file's repo is not registered; `--relayout`: lay the frame out again from the file) |
| Check a diagram (schema + EventStorming grammar) | `node scripts/awd.mjs design lint design/<file>.yaml` |
| Story candidates from EventStorming | `node scripts/awd.mjs design propose-stories design/x.es.yaml --into design/x.story-map.yaml --board …` |
| A workflow as a board | `node scripts/awd.mjs graph <workflow.yaml> --canvas` |
| Lint / golden-test a workflow | `node scripts/awd.mjs lint <wf>` · `… test <wf>` |

The MCP server also carries the diagram-file tools (`design_lint`, `design_draw`, `design_propose_stories`,
`design_egon`), `unprose_help` (what Unprose can do, to pass on to the person) and start prompts (`eventstorm`,
`storymap`, `kanban`, `wireframe`, `domain-story`, `structure`, `review`, `help`); in Claude Code the plugin offers the same as
`/unprose:<name>` slash commands.

## The loop

1. Choose the diagram by the shape of the content — what happens over time, how the system reacts, what does
   **not** happen and why → EventStorming; one concrete case of who does what with what → domain story (one
   scenario, no conditions, no "not"); who and what is involved, what each is responsible for and what they send
   each other, in no order → structure; a rule or a comparison ("only once per contact") → a definition / policy /
   hotspot or a note, not a story; scope → story map; work → kanban; a page → wireframe / UI mock; an agent
   pipeline → workflow. Link related elements across diagrams with `traces`. A domain story is told with the
   person, not guessed (docs/domain-story-review.md): ask who acts, then tell it back sentence by sentence.
   Collisions are a layout problem — change the layout, never the story.
2. Write the file, lint, draw; give the person the board URL.
3. Wait for comments (MCP `canvas_wait`), answer in the thread, record open questions as hotspots.
   Wait long (`timeoutSec` up to 1800) and don't poll: every return costs tokens; a one-line `nothing new … — wait
   again with since: N` means call again. `untilMention: true` wakes you only when you are @mentioned. Always-on
   watching is studio's job (docs/canvas.md "Watching cheaply"); raise your client's tool timeout (Codex
   `tool_timeout_sec`, Claude Code `MCP_TOOL_TIMEOUT`) — if it times out first, call again with the same `since`.
   When you ask the person to look at something, call `canvas_focus` (item ids or a frame key, plus a note) so
   their page takes them there, and include the returned link. In a text on the board, link to another place on it with
   `[label](#<diagram key>/<element id>)` (docs/canvas.md "Links in text").
4. On agreement: edit the file, lint, redraw.

Details: `docs/diagrams.md` (diagram files, EventStorming per the book), `docs/studio.md` (the comment →
agent session loop), `docs/canvas.md` (the canvas API and MCP tools).
