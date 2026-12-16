# Data schema — theme-explorer

`themes.json` is the **authored dataset** — the thing a human or the AI agent writes and edits by hand (or via the ingest/chunk/tag/score steps in `SKILL.md`). It holds only source-of-truth facts: who was interviewed, what themes exist, what they said, and the holistic score given to each interview × theme cell.

It does **not** hold the computed matrix (cell quote-counts, Theme Scores, row order). Those are *derived* — `scripts/build_report.py` recomputes them fresh every run from the signals and cell scores, and never trusts a stored number. That keeps one formula in one place (see `scoring-rubric.md`) and makes it impossible for a stale derived number to disagree with the data it was supposed to come from.

Validate `themes.json` against `themes.schema.json` (a JSON Schema) before building a report — `build_report.py` does this automatically if the `jsonschema` package is installed, and always runs its own stricter checks regardless (see "Validation" below).

## Top-level shape

```json
{
  "meta": { ... },
  "interviews": [ ... ],
  "themes": [ ... ],
  "signals": [ ... ],
  "cell_scores": [ ... ]
}
```

## `meta`

| Field | Type | Required | Notes |
|---|---|---|---|
| `study_title` | string | yes | Shown as the report's `<h1>`. |
| `generated` | string | yes | Display date, e.g. `"15 Oct 2026"`. Set once when the dataset is finalised; `build_report.py` never overwrites it. |
| `source_folder` | string | yes | Path to the transcripts this dataset was built from, for traceability. Use a relative path; the build keeps only the folder name of an absolute path, so no local user name ends up in the report. |
| `rubric_version` | string | yes | Must match the version at the top of `scoring-rubric.md`. |
| `focus` | string | no | What the study categorises, agreed with the user in Step 1 of `SKILL.md`, e.g. `"Pain points: why paying users cancel in the first three months"` or `"Open themes (no fixed focus)"`. Shown under the report title. Datasets without it still build. |
| `scale` | string | no | How to read the 1/3/5 cell scores: `"severity"` (default) for a pain-type focus, `"strength"` for any other focus (needs, motivations, feature requests, behaviours, open themes). Sets the labels in the report legend and tooltips, and the score column name in `signals.csv`. See `scoring-rubric.md`. |

## `interviews[]`

| Field | Type | Required | Notes |
|---|---|---|---|
| `interview_id` | string | yes | Stable ID, e.g. `"I01"`. Referenced by `signals[].interview_id` and `cell_scores[].interview_id`. |
| `source_file` | string | yes | Original transcript filename, for traceability (shown in the quote source details, which are hidden by default). If the filename contains a name (e.g. `I09-ben-hartley.md`), rename it when anonymising (e.g. `I09.md`). |
| `participant` | string | yes* | The participant's name. *Required unless the run is anonymised, in which case omit it and the report falls back to showing `interview_id` only — see `SKILL.md`'s anonymisation note. |
| `role` | string | no | Job title / segment, shown under the name wherever it appears. |

## `themes[]`

| Field | Type | Required | Notes |
|---|---|---|---|
| `label` | string | yes | Short, distinct name, e.g. `"Workouts repeat"`. Must be unique. Referenced by `signals[].themes[]` and `cell_scores[].theme`. |
| `definition` | string | yes | One sentence, shown in the theme drawer. |

This list must be confirmed with the user before scoring (see `SKILL.md` Step 3) — never invent or merge labels after scoring has started.

## `signals[]`

One row per meaningful segment of a transcript that speaks to the study's `focus` — for a pain-point focus, a problem, frustration, workaround, or unmet need; for another focus, whatever that focus asks about (a need, a motivation, a feature request, a behaviour).

| Field | Type | Required | Notes |
|---|---|---|---|
| `signal_id` | string | yes | Stable ID, e.g. `"I03-S07"`. Must be unique. |
| `interview_id` | string | yes | Must match an `interviews[].interview_id`. |
| `themes` | array of string | yes | One or more labels from `themes[].label`. **Empty array `[]` only if `unmapped` is `true`.** |
| `quote` | string | yes | Verbatim text from the transcript. Never paraphrased, never invented. |
| `source_ref` | string | yes | Timestamp if the transcript has one (`"06:42"`), otherwise a line range or paragraph number. |
| `unmapped` | boolean | no | `true` if this signal didn't fit any theme in the taxonomy. When `true`, `themes` must be `[]`. Kept for review — never dropped. |

Signals carry **no score of their own**. Severity (or strength) is scored per *cell* (interview × theme), not per quote — see `cell_scores[]` below and `scoring-rubric.md`. A multi-label signal (two or more entries in `themes`) contributes its quote as evidence to every cell it's tagged with.

## `cell_scores[]`

One row per **cell** — one interview's holistic score for one theme, covering all of that interview's signals for that theme together.

| Field | Type | Required | Notes |
|---|---|---|---|
| `interview_id` | string | yes | Must match an `interviews[].interview_id`. |
| `theme` | string | yes | Must match a `themes[].label`. |
| `score` | integer | yes | `1`, `3`, or `5` only. See `scoring-rubric.md`. |
| `rationale` | string | yes | One sentence explaining the score, citing what in the quotes drove it. Never leave blank. |

**Every `(interview_id, theme)` pair that appears in `signals[].themes` must have exactly one matching `cell_scores` entry, and vice versa** — `build_report.py` fails the build if either side has an entry the other doesn't (a dangling cell score, or scored signals with no cell score).

## What `build_report.py` derives (not stored in `themes.json`)

For each cell `(interview_id, theme)`:
- `count` — number of signals in that cell.
- `quotes` — the signals themselves, each with its `tags` (the signal's *other* theme labels, for "Also tagged" links).

For each theme:
- `score` — sum of its cell scores (the Theme Score).
- `mentions` — number of interviews with a cell for it.
- `avg` — `score / mentions`.
- `quotes` — total signal count across its cells.

Plus the row order (themes sorted by score, then mentions, then label — see `scoring-rubric.md`) and the overall max score (for the score-bar width).

## Build outputs

Given one `themes.json`, `build_report.py` always writes:

| File | Contents |
|---|---|
| `report.html` | The interactive report — `assets/report-template.html` with the derived data injected. |
| `signals.csv` | One row per signal: `signal_id, interview_id, themes` (joined with `;`), `severity` or `strength` (named after `meta.scale`; that signal's cell scores, joined with `;` — one per label it's tagged with), `quote`, `source_ref`, `unmapped`. |
| `unmapped-signals.md` | Only written if any signals are `unmapped: true`. Groups them by interview, for manual review. This is the "separate source file" unmapped signals live in — there is no in-report entry point for them. |

## Validation

Beyond JSON Schema structural checks, `build_report.py` enforces:

- Every `signal_id` and `interview_id` referenced actually exists.
- Every `themes[]` label used anywhere exists in the taxonomy.
- Every signal has at least one theme label, or is `unmapped: true` — never both, never neither.
- Every `cell_scores[].score` is `1`, `3`, or `5`.
- Every `cell_scores[]` entry has a non-empty `rationale` (an error, matching `minLength: 1` in `themes.schema.json`).
- `meta.scale`, if present, is `severity` or `strength`.
- `(interview_id, theme)` pairs match exactly between `signals[]` and `cell_scores[]` (see above).
- If `--transcripts-dir` is given, every quote is checked verbatim (exact substring match after whitespace normalisation) against its `source_file`.

Errors stop the build; warnings are printed but don't.
