---
description: Draw who is involved, what each is responsible for and what they send each other
argument-hint: <system or team>
---
<!-- generated from packages/canvas/src/prompts.ts by `npm run gen:commands`; edit it there -->

Draw the structure of $ARGUMENTS (if that is empty: this project — ask me which part of it) on the Unprose canvas: who and what is involved, what each one is responsible for, and what they send each other.
Write design/<name>.structure.yaml (docs/diagrams.md §6d):
- nodes, 15 at most: each with an id, a name, a kind — person, agent (an AI agent), program, store (a record or database), resource (something shared that runs out; give its limit), outside (not ours) — and `does`, one sentence saying what it is responsible for. Do not guess a responsibility: ask me.
- links: from, to, a kind — control (asks or approves), data (hands something over), event (tells) — and a label naming what is sent, in a few words. When something comes back, use `back` on the same link.
- groups for what belongs together, and `facts` with `as_of` only for numbers you have read somewhere.
There is no order in a structure: no step numbers in the labels. If the order matters, that is a workflow or an EventStorming; one case told step by step is a domain story. More than 15 nodes means two levels: draw the whole first, then one structure per part, and point to it with `opens: <key>` on its card.
The canvas places the cards and runs the lines, so write no positions. Check it with design_lint, draw it with design_draw, look at it with canvas_snapshot, then tell me in two or three sentences what it says and ask who or what is missing.
If the board should show two languages, keep the card text short — a bilingual title like "Order placed · 訂單已成立" (about 32 characters / 12 字 per language on a sticky, 50 / 20 on a kanban card) — and put the full text where the kind keeps longer text (kanban description, story acceptance, wireframe / UI note, domain-story note, EventStorming definitions or hotspots); never enlarge a sticky to fit text.
Give me the board link, call canvas_focus on the frame, then wait for my comments (canvas_wait) and answer each in its thread. Change the file only after I agree, then lint and redraw. Talk with me in the language I use.
