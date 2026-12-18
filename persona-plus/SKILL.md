---
name: persona-plus
description: >-
  Build and maintain evidence-backed personas that both people and agents use. Each persona
  is a folder: PERSONA.md (lean, for agents using the persona: every statement is a claim
  with an ID, a status set by rule from the evidence and the date of its latest evidence),
  RESEARCH.md (studies, verbatim evidence, research plan, image prompts, change log),
  persona.html (two screens for people, the persona and its two worst moments, with an
  icon on every statement showing research-backed or guess), AGENTS.md and img/. Agents propose changes, humans accept them. Use when the user wants to create a persona from
  research or team knowledge, fold new research (interviews, tickets, surveys, analytics)
  into a persona, set up a weekly check for new research, audit a persona's weak spots, plan
  research, make image prompts or PNGs for slides, or check a concept, priority, copy or idea
  against a persona.
metadata:
  version: 1.0.0
  author: Adam Waliszewski
  website: https://adamwaliszewski.com
---

# Persona+

By Adam Waliszewski · [adamwaliszewski.com](https://adamwaliszewski.com)

A persona that is both the human face of a user and the agent-readable source of truth about them. Every statement traces back to evidence or is openly marked as a guess. Agents keep it up to date; humans decide what goes in.

`<skill>` below is this skill's folder. Commands use `python`; use `python3` or `py -3` if that is what the machine has.

## What makes this work

1. **Every statement is a claim** with an ID (`P1-PAIN-03`) that people and agents cite, a status and its evidence. persona.html shows one of two icons next to every statement: **research** (solid tick) or **guess** (dashed "?"). There are no hover tooltips: clicking the icon (or Enter) opens the evidence panel on the side with every quote and its trace: source, date, where in the original, study, notes, contradicting quotes and the basis.
2. **Status is set by rule.** No supporting evidence = `guess`, even if something contradicts it. 1–2 distinct sources, or contradicted = `signal`. 3+ distinct sources, not contradicted = `confirmed`. The script computes it, so everyone gets the same answer. No confidence scores.
3. **Concept first, evidence attached.** The persona describes the user's job in general. If there is a proto-persona or team concept, it sets the claims; research is linked where a quote genuinely fits, and the rest stays a visible guess. One study never reframes the persona: its topic and wording (feature names, metrics) stay in the quotes. The page shows claims in PERSONA.md order, so what matters most comes first, backed or not. People decide that order; evidence and dates don't.
4. **Lean for use, full for research.** PERSONA.md holds the story and the claims, and is all an agent needs to use the persona. RESEARCH.md holds what's behind it: studies, evidence quotes, research plan, image prompts and the change log. persona.html (for people) is generated from both and leads with the story; quotes sit behind "In their words" and the icons. AGENTS.md says what lives where. Images live in `img/`. Research originals stay where the team keeps them; nothing is copied.
5. **Agents propose, humans accept.** Claims and evidence change only through a proposal: the human accepts or rejects each change, the script applies the accepted ones and adds a change log entry. Rejected changes leave no trace. A hand edit to claims, evidence or studies is caught by a hash check.
6. **Simple model, problem first.** Five parts: job & goals, pains, pain moments, behaviours, context ([references/persona-model.md](references/persona-model.md)).
7. **Agents never look at the pictures.** Images are files in `img/`; their prompts describe them in words. Nothing an agent reads carries image data.

The contract is [references/file-format.md](references/file-format.md). Read it before the first edit of a session.

## Start: find the personas home

1. Look for a Persona+ pointer in the project's agent instruction file (`AGENTS.md`, `CLAUDE.md` or similar).
2. No pointer: look for folders with a `PERSONA.md` that has `schema: persona-plus/3`.
3. Nothing found (first use): **ask the user where to store personas** (suggest `personas/` at the project root). Create the folder. Then offer to add the pointer from [references/agent-pointer.md](references/agent-pointer.md) to the project's agent instruction file. Add it only with the user's OK.

Inside a persona folder, read `AGENTS.md`, then `PERSONA.md`. Open `RESEARCH.md` only to check quotes, update or plan research. Never read `persona.html` for facts and never open files in `img/` (see [Images](#images)).

Then pick the mode. If unclear, ask.

| Mode | When |
|---|---|
| `create` | New persona for a product, segment or initiative |
| `update` | New research arrived |
| `watch` | Set up or run the weekly check for new research |
| `review` | Audit before a decision, or periodically |
| `research` | Plan what to collect next |
| `images` | Write or refresh image prompts, fill image slots |
| `export` | PNGs of the two screens for slides |
| `use` | Evaluate a concept, prioritise, find opportunities, write copy, brainstorm |

## create

1. **Frame.** Agree in 2–4 lines: product or problem space, the segment, the decision this persona should inform. Pick the persona ID (`P1`, or the next free one) and a folder name (`p1-<slug>`). Ask whether a proto-persona, earlier persona or team concept exists for this segment; if so, it is the backbone (step 4).
2. **Inventory sources** with the checklist in [references/research-guide.md](references/research-guide.md). Ask where research lives; those folders become the persona's watched `### Folders`. Each piece of research becomes a study (what, when, who, where the originals are). Note what each study was about: a study about one feature can confirm a persona but must not define it.
3. **Collect more (optional).** If the user wants, coach them first (`research` mode). Don't block on it: thin data is fine if the guesses are visible.
4. **Concept first.** If there is a proto-persona or team concept, turn every point in it into a claim in the five parts, in the concept's own meaning (guesses with a `basis` for now). Without one, draft the concept with the human from what they know about the segment. Write claims about the user's job in general, not about the feature a study looked at.
5. **Attach evidence** with [references/synthesis-rules.md](references/synthesis-rules.md) and [references/persona-model.md](references/persona-model.md). Read every source in full. Link a quote to a claim only where it genuinely fits; a claim nothing fits stays a guess. Every evidence item is a verbatim quote (or a stated number) with its study, source, date and where in the original (timestamp, page, row). Research findings the concept doesn't cover become new claims only if they are about the persona's job in general; list them separately for the human. For many sources, split them across subagents if your agent supports that, and merge.
6. **Pick 2–4 pain moments**, each with a title, a scene and its pains. Write the scene as a short story (who, where, what happens, what they feel); it is the main text on the moments screen. A moment can be a guess.
7. **Write the story** (3–5 sentences restating claims only), the signature quote, and the image prompts ([references/image-prompting.md](references/image-prompting.md)). The story is the highlight of the persona screen; the signature quote opens in the side panel from "In their words".
8. **Order the claims.** In each part, write the claims that define the persona first: the page shows the first few of each part (3 context, only while there is no story; 3 outcomes, 3 feelings, 4 pains, 3 behaviours, 2 moments), in the order of PERSONA.md, whatever their status.
9. **Review with the human before writing the files:** claims by part in page order, which come from the concept and which from research, the guesses and their basis, the moments. For each claim, say how many people support and contradict it. Also ask about anyone you left out or kept although they only partly fit the segment. Change what they ask.
10. **Draft `PERSONA.md`** (story and claims, statuses as `?`) and **`RESEARCH.md`** (studies, evidence, plan with the files you read under `### Read`, images) in the persona folder, then:
   ```
   python <skill>/scripts/persona.py new <folder> --author "agent, approved by <name>" --batch "<what the sources were>"
   ```
   The script computes statuses, checks quotes against the files under `### Read`, writes AGENTS.md, the first change log entry and persona.html, and creates `img/`. Fix every error it reports. Don't copy research files into the persona folder.
11. **Offer the weekly check** (`watch`). Don't set it up without a yes.

## update

1. **Find new material**: what the user gives you, plus `python <skill>/scripts/persona.py scan <folder>` (files in watched folders not read yet). Read each in full.
2. **Map** every relevant signal to the persona with [references/synthesis-rules.md](references/synthesis-rules.md): support, contradict, modify, retire or add. Get new IDs with `next-id`.
3. **Write a proposal** `proposal-YYYY-MM-DD.json` in the persona folder ([format](references/file-format.md#change-proposals)). One change per idea, each with a rationale and evidence. Add new research as a study (`next-id <folder> S`). List every file you read in `files`, including ones that changed nothing.
4. **Preview and present**: `python <skill>/scripts/persona.py proposal <folder> <proposal.json>`. Show each change with the status it would cause (e.g. `signal -> confirmed`). New claims go last in their part, so they may not reach the page. When new research makes a claim matter more to the persona than one the page shows, propose a `move` as a separate change: say what enters the page, what drops off and why (the preview lists both). The human decides; never move a claim just because it is new or often mentioned. Ask: accept all, accept some by ID (`C1, C3`), or reject.
5. **Apply only what was accepted**:
   ```
   python <skill>/scripts/persona.py apply <folder> <proposal.json> --accept C1,C3 --approved-by "<name>" --summary "<what the accepted changes say>"
   ```
   Write the summary from the accepted changes only. The script updates statuses and dates, adds the change log entry, rebuilds persona.html and flags images of changed moments. Delete the proposal file.
6. Refresh RESEARCH.md › Plan: source states and counts, and research questions the new evidence answers. If a moment changed, refresh its image prompts. If the story now says something no claim supports, edit it in PERSONA.md. Then run `build`.

## watch

A weekly check that keeps the persona up with discovery. It **drafts, never applies**.

1. **Ask first.** Explain what it does and ask whether to set it up. Never schedule anything without a clear yes. Confirm the folders to watch (RESEARCH.md › Plan › `### Folders`), the day and time, and where the user wants to hear about results.
2. **Schedule** it with your agent's own scheduling feature (scheduled tasks, automations, cron-like jobs), if it has one, with a prompt like:
   > Run persona-plus `watch` for the persona in `<folder>`: run `scan`; if there are new files, read them, draft `proposal-YYYY-MM-DD.json` as in `update`, preview it with `proposal`, and tell me what it would change. Don't apply anything.

   If the agent can't schedule, say so. The check then runs whenever the skill is used (step 3), and the agent pointer makes other agents offer updates when they handle research.
3. **Each run** (or at the start of any session on this persona): run `scan`. No new files: report that in one line and stop. New files: do `update` steps 1–4 and stop at the preview. The human accepts later; then run `apply`.
4. **Stop or change** the schedule when the user asks, and confirm it's gone.

## review

Run `python <skill>/scripts/persona.py review <folder>` and turn it into a short report:

- guesses and single-source claims, most decision-relevant first
- contradictions, with both sides quoted
- gaps: parts with no claims or no backed claims
- unread research files, outdated or missing images
- the 3–5 next research steps that would close the most decision-relevant gaps; offer to add them to RESEARCH.md › Plan › `### Backlog` (edit, then `build`)

Never raise staleness flags. Dates are shown; whether old means wrong is the team's call.

## research

Act as a research coach with [references/research-guide.md](references/research-guide.md): show the source checklist (covered vs missing), then write what the user asks for: an interview guide on the main job and the pain moments, survey questions that test specific guesses, analytics checks for behaviours, and how to prepare each source. Tie every question to the claim IDs it would settle.

## images

Follow [references/image-prompting.md](references/image-prompting.md). The user makes images in their own tool; `python <skill>/scripts/persona.py prompts <folder> [IMG-ID]` prints the full prompts to paste. persona.html also shows a quiet "No image yet · Copy prompt · view" note in every empty image slot (portrait, scene, POV); "view" opens the prompt in the side panel with the file name to save the image as.

- **Don't open image files.** What an image shows is in its prompt in RESEARCH.md › Images. When someone shares an image path, read its entry there instead. Open an image only if the user explicitly asks you to look at it.
- To fill a slot: save the file as `img/<id>.png` (move it without opening it) and run `build`; it finds the file and records the path in RESEARCH.md › Images. Remove `outdated: yes` if it replaces an outdated image.
- Images are files in `img/` only: never `data:` URIs or URLs.

## export

```
python <skill>/scripts/persona.py png <folder> [--out DIR]
```

Saves the two screens of persona.html as 1600×900 PNGs in `export/` (`<id>-persona.png`, `<id>-moments.png`) with a headless Chromium-based browser. Without one, tell the user to open `persona.html#x-persona` (or `#x-moments`) and take a screenshot. Check the PNGs look right before reporting; this is the one time looking at an image is part of the job.

## use

Grounded work on top of the persona, from PERSONA.md. Details in [references/use-modes.md](references/use-modes.md): **evaluate** a concept, **prioritise** initiatives, find **opportunities**, write in the user's **voice**, **brainstorm**. In every output: cite claim IDs, say when a conclusion rests on a guess, never invent a need. If one is missing, call it a new guess and offer an `update`.

## Editing things that are not claims

Story, signature quote, related personas and frontmatter text (PERSONA.md); Plan and Images (RESEARCH.md): edit directly, then `python <skill>/scripts/persona.py build <folder>`. `build` refuses hand edits to claims, evidence or studies (the hash no longer matches). Undo them and write a proposal. Only if the human explicitly agrees, record a hand edit with `build --summary "why" --author <name>`.

## Check before reporting

1. `python <skill>/scripts/persona.py check <folder>`: zero errors. Fix every quote it can't find in the originals; mention warnings that are real gaps.
2. Render and look at persona.html, not just the data: if a Chromium-based browser is available, take a headless screenshot (`--headless=new --window-size=1440,1900 --screenshot=...`) and read it. Look for broken layout and statements cut off, especially on the persona screen.

## Report

Short: the folder path; claim counts (backed vs guesses); what changed (IDs added, status changes); the top 1–3 gaps or contradictions; the next research step. Remind the user the folder holds research data and should stay within the team.

## Files

- [assets/persona-template.html](assets/persona-template.html): styles for the two screens (persona, moments), the evidence side panel (click an icon; `persona.html#ev=<claim ID>` links straight to it), the "No image yet · Copy prompt" notes in empty image slots and the PNG export; `build` fills it from PERSONA.md and RESEARCH.md.
- [assets/AGENTS-template.md](assets/AGENTS-template.md): the per-persona AGENTS.md that `new` writes: what lives where, where new things go, rules for agents.
- [references/file-format.md](references/file-format.md): the contract: folder, PERSONA.md, RESEARCH.md, status rule, proposals.
- [references/persona-model.md](references/persona-model.md): the five parts and how to write claims.
- [references/synthesis-rules.md](references/synthesis-rules.md): turning sources into claims and mapping new research.
- [references/research-guide.md](references/research-guide.md): source checklist, interview guide, survey and analytics tips.
- [references/image-prompting.md](references/image-prompting.md): character sheet, prompt templates, keeping agents away from images.
- [references/use-modes.md](references/use-modes.md): evaluate, prioritise, opportunities, voice, brainstorm.
- [references/agent-pointer.md](references/agent-pointer.md): the block for a project's agent instructions.
- [scripts/persona.py](scripts/persona.py): `new`, `build`, `check`, `review`, `proposal`, `apply`, `scan`, `next-id`, `prompts`, `png`. Standard library only.
- [examples/](examples/): a finished fictional persona (ExampleFit, a home-workout app) built in two rounds, with the round-2 proposal (already applied; it shows the proposal format).
