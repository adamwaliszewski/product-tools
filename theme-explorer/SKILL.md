---
name: theme-explorer
description: Turn a folder of user research interview transcripts into a scored, interactive theme explorer (HTML heatmap report + CSV), focused on what the user wants to know (pain points, needs, motivations, feature requests, behaviours, or open themes). Rows = themes ranked by score, columns = interviews, cell colour = how severe or strong each theme was for each person, every claim backed by a verbatim quote. Use when the user says "analyse these interview transcripts for themes", "build a theme explorer from our user research", "theme explorer", "pain point matrix", "what needs or motivations come up in these interviews", "score the research interviews", "add these new interviews to the theme explorer", or points at a folder of transcripts and asks what themes, pain points or needs come up across them.
metadata:
  author: Adam Waliszewski
  website: https://adamwaliszewski.com
  version: 1.0.0
---

# Theme Explorer

By Adam Waliszewski · [adamwaliszewski.com](https://adamwaliszewski.com)

Turns a folder of interview transcripts into a structured, reviewable dataset of theme signals (`themes.json`) and an interactive HTML report (a heatmap: rows = themes sorted by score, columns = interviews, cell colour = 1/3/5 score — the darker the cell, the more severe or the stronger the theme for that person). The user chooses what to categorise by (the focus): pain points, needs, motivations, feature requests, behaviours, their own area, or no fixed focus at all. Works for user research in any domain — B2B or consumer, software, hardware or services — not one specific topic.

**Consistency matters more than cleverness.** Use the fixed template (`assets/report-template.html`) and fixed schema (`references/data-schema.md`, `references/themes.schema.json`) every time. Never rewrite the template to fit one dataset — if the design genuinely needs to change, that's a decision for the user, made once, applied to the template itself.

## Non-negotiables

- **Agree the focus first.** Never extract signals before the user has chosen a focus or agreed to open themes (Step 1). Signals, themes and scores all follow that focus.
- **Verbatim quotes only.** Never paraphrase a quote, invent one, or silently drop a signal.
- **Multi-label is allowed and expected.** A signal can map to more than one theme if it genuinely reflects several. Never force a single label.
- **Nothing is ever silently dropped.** A signal with no fitting theme is `unmapped: true`, not discarded.
- **Confirm the taxonomy before scoring.** Never score against a theme list the user hasn't seen and approved.
- **Score the cell, not the quote.** The score is one holistic 1/3/5 judgement per (interview × theme), read from all of that person's quotes on the topic together — never a per-quote number, never a formula over quote counts. It reads as severity for a pain-type focus and as strength for any other focus. See `references/scoring-rubric.md`.
- **Always write a rationale.** Every cell score needs a one-line rationale citing what drove it. Never leave it blank.
- **Ask about names before building.** The report shows participant names throughout (columns, drawer, avatars). During Ingest, ask whether to show names or anonymise. Names suit a report that stays with the research team; anonymise anything shared more widely or when participants were promised confidentiality. To anonymise: omit `participant` so the report shows interview IDs only; remove identifying details from `role`; rename any `source_file` that contains a name (e.g. `I09-ben-hartley.md` → `I09.md`, and rename the transcript file to match); and replace names of people inside quotes (participants and anyone they mention: family, colleagues, friends) with a neutral marker such as `[name]`, keeping product and brand names. Redact whole transcript copies, not only the quoted lines, store them next to the outputs (e.g. `output/transcripts-anon/`), and point `--transcripts-dir` at them. In `role`, drop employer, place and age where they could identify someone. Keep `meta.source_folder` a relative path. Say in the summary that the report is anonymised.
- **The template is fixed.** `scripts/build_report.py` only fills data into `assets/report-template.html` — it is never rewritten per run.

## Workflow

### 1. Ingest and agree the focus

Ask the user which folder holds the transcripts if not already given. Assign each transcript a stable interview ID: keep an ID already in the file name (`I03-…`), otherwise `I01`, `I02`, … in file order, and record the mapping as `interviews[]` (see `references/data-schema.md`). Capture `participant` (name) and `role` if the transcript states them, and ask whether the report should show names or be anonymised (see Non-negotiables).

Then ask what to categorise by. Offer: pain points, needs, motivations, feature requests, behaviours, their own area, or "no fixed focus". Also ask whether they have an interview guide, discussion scenario or research questions. If they do, read it and propose a focus derived from it (for example, a guide built around "why did you stop?" suggests a pain-point focus on reasons for leaving). If the user has no focus, read the transcripts and propose general themes in Step 3 without a fixed focus.

Record the agreed focus in `meta.focus` as one short line (e.g. `"Pain points: why paying users cancel in the first three months"`, or `"Open themes (no fixed focus)"`). Set `meta.scale` to `"severity"` for a pain-type focus (pain points, problems, barriers, reasons for leaving) and `"strength"` for anything else, including open themes. See `references/scoring-rubric.md`.

### 2. Chunk into signals

Read each transcript and pull out **signals**: meaningful segments that speak to the agreed focus. For a pain-point focus, that's where the participant raises a problem, frustration, workaround, or unmet need. For a needs focus, it's what they need or are trying to get done; for motivations, why they do or chose something; for feature requests, what they ask for; for behaviours, what they actually do and how. With no fixed focus, take any segment that says something substantive about their experience. Use the research questions or guide, if given, to judge what's relevant. Ignore interviewer questions and small talk, but use them as context for what a signal means. Each signal gets a `signal_id` (`I03-S07`), a verbatim `quote`, and a `source_ref` (timestamp if present, otherwise a line range or paragraph number).

### 3. Build and confirm the theme taxonomy

- If the user supplies a theme list, use it as given.
- Otherwise, derive one inductively from the signals: short, distinct labels that fit the focus (e.g. "Workouts repeat" for pain points, "Wants to train with a friend" for needs) with a one-sentence definition each. Merge near-duplicates. With no fixed focus, group by whatever topics come up most.
- **Show the proposed taxonomy to the user and wait for confirmation or edits before tagging or scoring anything.** This is a hard stop, not a formality — the taxonomy can't change after scoring starts without re-scoring.

### 4. Tag signals (multi-label, nothing dropped)

For each signal, assign every theme it genuinely reflects — one or several. If truly none fit, set `themes: []` and `unmapped: true`. List unmapped signals for the user at the end (step 9); don't ask about each one individually unless something seems mistaggable.

### 5. Score each cell — one holistic score per cell

A **cell** is one interview's full set of quotes for one theme. Read `references/scoring-rubric.md` before scoring the first dataset — it has the 1/3/5 scale in both readings (severity and strength), worked examples, and the "when torn, pick the lower" rule. For each cell:

1. Gather that interview's signals tagged with that theme.
2. Read them together as one account of the topic.
3. Assign one score. Severity reading: **1** (minor friction), **3** (moderate issue), **5** (severe/blocking). Strength reading: **1** (passing mention), **3** (clear signal), **5** (strong/central).
4. Write a one-line `rationale`.

Record these as `cell_scores[]` (see `references/data-schema.md`). Every `(interview, theme)` pair that has signals must get exactly one cell score — `build_report.py` fails the build if any are missing or orphaned.

### 6. Write the dataset

Write `themes.json` following `references/data-schema.md` exactly (validate mentally against `references/themes.schema.json`). This file is the source of truth — the report is generated from it, never hand-edited separately. Signals carry no score of their own; only `cell_scores[]` does.

### 7. Build the report

Run from this skill's folder (or give the full path to the script). Needs Python 3.8+ and no other packages; if `jsonschema` is installed it is used for an extra structural check.

```bash
python scripts/build_report.py path/to/themes.json -o path/to/output
```

On Windows, use `py -3` instead of `python` if `python` is not on the PATH. Add `--transcripts-dir path/to/transcripts` to also verify every quote appears verbatim in its source file. This writes, into the output directory:

- `report.html` — the interactive theme explorer report.
- `signals.csv` — one row per signal, for spreadsheet review.
- `unmapped-signals.md` — only if any signals are unmapped; grouped by interview, for manual review. (There is no in-report entry point for unmapped signals — this file is where they live, by design.)

The script computes all cells and Theme Scores itself (sum of cell scores; ties broken by mentions, then label A–Z — see `references/scoring-rubric.md`); it never trusts a precomputed number from the JSON.

**Report behaviour worth knowing:** the cell score is shown as a heatmap (light → dark blue for 1 → 3 → 5), not sized dots, with severity or strength labels following `meta.scale`. The focus, if set, appears under the study title. In the theme drawer, each quote's source details (timestamp, source file, signal ID) are hidden by default and revealed with the "Show details" toggle at the top of the drawer; the toggle state persists while the report stays open.

### 8. Validate

`build_report.py` always runs its checks before writing anything (see "Validation" in `references/data-schema.md`) and exits non-zero on error. Read its output — fix the dataset and re-run rather than editing the generated HTML by hand.

### 9. Report back to the user

Summarise: the focus, number of interviews, number of signals (mapped vs. unmapped), number of themes, and the top 5 themes by score (the script prints this — relay it, don't recompute). Point to `report.html`, `signals.csv`, and `unmapped-signals.md` (if present) by path. Flag unmapped signals by name if there are only a few; otherwise just the count and the file to review.

## Adding interviews to an existing run

When the user brings more transcripts for a study that already has an approved taxonomy and `themes.json`:

1. **Keep what's there.** Existing interview IDs, signals, themes and cell scores stay as they are. Keep the same `meta.focus` and `meta.scale`. Add the new transcripts to the same transcripts folder.
2. **Ingest the new ones only.** Give them the next IDs (`I13`, `I14`, …) and ask about names as in Step 1 if the study's choice isn't clear.
3. **Chunk and tag against the approved themes.** Extract signals from the new transcripts (Step 2, same focus; use the research questions or guide if given), and tag them against the existing taxonomy (Step 4). Signals that don't fit are `unmapped: true`.
4. **Score the new cells only** (Step 5) and rebuild the report (Steps 7 to 8).
5. **Propose new themes, don't add them silently.** If several new unmapped signals point the same way, propose a new theme (label and definition) to the user. Only if they approve it: add it to `themes[]`, re-read **all** interviews, old and new, for that theme, tag matching signals (add new signals from old transcripts if needed, or re-tag existing ones), score that theme's cells across every interview, and rebuild. Leave every other theme and score unchanged.
6. **Report back** as in Step 9, and say what changed: new interviews, any new theme, and how the top 5 moved.

## Reference files

- `references/scoring-rubric.md` — the 1/3/5 scale (severity and strength readings), the holistic cell-scoring method, the Theme Score formula, and the tie-break rule.
- `references/data-schema.md` — full `themes.json` field reference, what's derived vs. authored, and the validation checks.
- `references/themes.schema.json` — JSON Schema for `themes.json`.
- `assets/report-template.html` — the fixed report template. Edit this (not a generated report) if the design needs to change, then re-run `build_report.py` on every existing dataset to pick it up.
- `scripts/build_report.py` — reads the dataset, validates, computes scores, injects into the template, writes `report.html` / `signals.csv` / `unmapped-signals.md`.
- `examples/` — a worked example: 12 fictional interviews about early churn from a made-up home-workout app ("ExampleFit"), in `examples/transcripts/`, turned into `sample-data.json`, `sample-report.html`, `signals.csv` and `unmapped-signals.md`. Its focus is pain points (severity reading). It has 151 signals, 9 themes, several multi-label signals, 4 unmapped signals and both tie-break rules in action (equal score split by mentions, then by label). Use it to sanity-check changes to the template or build script before running on real data: `python scripts/build_report.py examples/sample-data.json -o check-output --transcripts-dir examples/transcripts`, then compare `check-output/` with `examples/` (the build writes `report.html`; the shipped copy is `sample-report.html`). Delete `check-output/` afterwards.
