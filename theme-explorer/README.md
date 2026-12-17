# Theme Explorer

![Theme Explorer report: nine themes ranked by score against twelve fictional interviews, darker cells mean stronger signals](docs/preview.png)

Interview synthesis is where discovery slows down: affinity mapping by hand is hard to repeat, and a quick AI summary paraphrases quotes you can't defend. Theme Explorer is an agent skill that turns 5–30 interview transcripts into a ranked heatmap of what came up, for whom and how strongly. Every score has a written reason, and every quote is checked word for word against the transcripts.

In my own work, a synthesis that used to take a researcher about five person-days now takes about an hour. I have used it on two real research rounds, with 11 and 4 hours of interviews.

You choose the focus (pain points, needs, motivations, feature requests, behaviours or your own area), or let the skill propose themes when you don't have one yet. The output is an interactive report: themes as rows (ranked by score), interviews as columns, cell colour showing how severe or strong each theme was for each person.

By **Adam Waliszewski** · [adamwaliszewski.com](https://adamwaliszewski.com)

> **[Try the live example report](https://adamwaliszewski.github.io/product-tools/theme-explorer/examples/sample-report.html)**, built from 12 fictional interviews, or open `examples/sample-report.html` locally.

## Why use it

Synthesising interviews by hand, with sticky notes and affinity mapping, is slow and hard to repeat. In practice it often lands on a researcher, because the product manager has no time for it, so the team gets the findings second-hand and filtered through one person's view. A plain AI summary is fast, but it paraphrases quotes and drops the outliers, so you can't defend it to stakeholders. Theme Explorer turns qualitative data into quantitative data you can rank, compare and check:

- **Every quote is real.** Each quote is checked word for word against the transcripts.
- **You approve the themes.** Nothing is scored until you've seen and approved the theme list.
- **Every score has a reason.** Each person × theme score comes with a one-line written rationale.
- **The ranking is reproducible.** A script, not the AI, does the maths, so the same data always gives the same order.
- **Studies stay comparable.** One fixed report template for every study.
- **It grows with your research.** Add more transcripts later and update the report without starting over.

Because every interview is read and scored the same way, the last call you had and the view you already held carry less weight. You can focus on the conversations while the repetitive analysis is automated, and decide from evidence rather than gut feeling. The output is evidence to audit, not an answer to trust.

## Who it's for

Anyone synthesising **5 to 30 interviews** who needs to answer "what came up, for whom, and how much?" without losing the link back to what people actually said:

- **Product managers and designers** deciding what to fix or build first
- **User researchers** synthesising a round of interviews and sharing it with a team
- **Founders and small teams** doing their own discovery without a research ops function

It works for any domain: B2B or consumer, software, hardware or services.

**Not for:** survey or quantitative analysis, or a full research repository (Dovetail-style tools that store and tag research across many studies).

## What you get

| Output | What it is |
|---|---|
| `themes.json` | The dataset: the study focus, interviews, approved themes, every signal with its verbatim quote and timestamp, and one scored cell per interview × theme with a written rationale. The source of truth. |
| `report.html` | The interactive report. A single HTML file you can email or put on a shared drive (it loads its fonts from Google Fonts and falls back to system fonts offline). |
| `signals.csv` | One row per signal, for spreadsheet review, filtering and pivot tables. |
| `unmapped-signals.md` | Signals that didn't fit any theme, grouped by interview. Only written if there are any. |

In the report you can click a theme to read all its quotes, click a cell to read one person's quotes on that theme, jump to related themes via "Also tagged", and switch on **Show details** to see each quote's timestamp, source file and signal ID. The focus is shown under the study title.

![A theme opened from the heatmap: score 26, six of twelve interviews, and every quote grouped by person](docs/report-theme.png)

*Click a theme: the score is broken down into the people and quotes behind it.*

![One person's quotes on one theme, with timestamp, source file and signal ID under each quote](docs/report-quote-trail.png)

*Click a cell and switch on Show details: every quote leads back to the minute and file it came from.*

## How it works

You point your agent at a folder of transcripts and ask it to build a theme explorer. The skill then walks through nine steps:

1. **Ingest and agree the focus.** Each transcript gets a stable ID (`I01`, `I02`, …). The agent asks whether to show participant names or anonymise the report. It then asks what to categorise by: pain points, needs, motivations, feature requests, behaviours, your own area, or no fixed focus. If you have an interview guide or research questions, it can read them and propose a focus.
2. **Chunk into signals.** The agent pulls out every moment that speaks to the focus (for pain points: a problem, frustration, workaround or unmet need) as a **verbatim** quote with a timestamp or line reference. Interviewer questions and small talk are used for context only.
3. **Build the taxonomy.** Themes are derived from the signals (or taken from your own list): short labels with a one-sentence definition each. **The agent stops and asks you to approve or edit the list** before tagging anything.
4. **Tag.** Each signal gets every theme it genuinely reflects (one or several). Signals that fit nothing are marked *unmapped*, never dropped.
5. **Score.** Each cell (one interview × one theme) gets one holistic 1/3/5 score with a one-line rationale. See [How scores are calculated](#how-scores-are-calculated).
6. **Write the dataset** to `themes.json`.
7. **Build the report** with `scripts/build_report.py`, which fills the fixed template in `assets/` with your data.
8. **Validate.** The script checks the dataset before writing anything and can check every quote word for word against the transcripts.
9. **Report back** with the focus, the counts, the top 5 themes and where the files are.

### Design principles

Each principle is a product decision with a cost:

- **Focus first.** Signals, themes and scores all follow the question you want answered. It takes one question up front, and it keeps the analysis from drifting into everything at once.
- **You approve the themes before anything is scored.** It is slower than letting the model run end to end, but the person who owns the decision owns the frame.
- **One holistic 1/3/5 score per person and theme.** Coarser than a 1–10 scale or a formula over quote counts, but consistent between runs and easy to defend in a review.
- **A script, not the model, does the maths.** Theme Scores and the row order are recomputed from the cell scores every time, so the same data always gives the same ranking.
- **Verbatim quotes only, nothing silently dropped.** Quotes are never paraphrased, the build can prove it (`--transcripts-dir`), and signals that fit no theme land in `unmapped-signals.md`.
- **One fixed template.** Every study looks the same, which gives up a custom look per study in exchange for reports you can compare over time.

## How scores are calculated

Scoring happens at two levels. Full detail is in [`references/scoring-rubric.md`](references/scoring-rubric.md).

### 1. Cell score: how much did this theme matter to this person?

The agent reads all of one participant's quotes on one theme **together** and gives one score. For a pain-type focus the score reads as **severity**; for any other focus (needs, motivations, feature requests, behaviours, open themes) it reads as **strength**:

| Score | Severity (pain points) | Strength (any other focus) |
|---|---|---|
| **1** | Minor friction: passing remark, easy workaround | Passing mention: said once, hedged, no example |
| **3** | Moderate issue: clear complaint, time or effort lost | Clear signal: stated directly, backed by an example |
| **5** | Severe / blocking: strong emotion, raised repeatedly, stopped them, considering giving up or switching | Strong / central: raised unprompted or repeatedly, drives real decisions |

It is a judgement, not a formula: three mild quotes don't add up to a 5, and one angry quote doesn't automatically make the cell a 5. When torn between two levels the agent picks the lower one and says so in the rationale. In the report, the darker the cell, the higher the score.

### 2. Theme Score: how important is this theme across the study?

```
Theme Score = sum of that theme's cell scores across all interviews
```

This rewards themes that are both **severe (or strong)** and **widespread**. Two supporting numbers are shown too: **mentions** (how many interviews raised it) and **average** (score ÷ mentions).

From the example report (focus: pain points):

| Theme | Cell scores | Theme Score | Mentions | Average |
|---|---|---|---|---|
| Missed days feel like failure | 5, 5, 3, 3, 5, 5 | **26** | 6 | 4.3 |
| Plan ignores level or limits | 1, 3, 5, 5, 3, 3, 1, 3, 1 | **25** | 9 | 2.8 |

Fewer people raised the first theme, but it hurt them much more, so it ranks first.

### Ties

If two themes have the same Theme Score:

1. The one raised by **more interviews** ranks higher. In the example, "Workouts repeat" (11, 5 interviews) ranks above "Reminders at the wrong time" (11, 3 interviews).
2. If still tied, they're sorted **alphabetically**, so the order is stable. In the example, "Billing feels like a trap" and "Unsure if it's safe" both score 14 across 4 interviews.

The build script always recomputes every score and the row order from the cell scores. It never trusts a number typed into the JSON.

## Adding more interviews later

Research rarely arrives in one batch. When you have new transcripts for a study you've already run, put them in the same folder and ask your agent to add them to the theme explorer:

1. The new interviews get the next IDs (`I13`, `I14`, …). Existing interviews, themes and scores stay as they are.
2. The agent tags the new signals against your **approved themes**, scores the new cells and rebuilds the report.
3. If new signals don't fit any theme, the agent **proposes** a new theme. Only if you approve it does it re-read every interview, old and new, for that one theme and score it across all of them. Everything else stays unchanged.

Your interview guide or research questions can inform this step too. Because existing scores don't move, you can see exactly what the new interviews changed.

## Working with the intermediate files

The report is generated, but `themes.json` and `signals.csv` are yours to work with. Edit `themes.json` (or ask your agent to), then rebuild:

```bash
python scripts/build_report.py path/to/themes.json -o path/to/output --transcripts-dir path/to/transcripts
```

On Windows, use `py -3` if `python` isn't on the PATH.

Some things you can do:

- **Refine the taxonomy.** Rename a theme, merge two that overlap, or split one that's too broad. Ask the agent to re-tag and re-score only the affected cells, then rebuild. The validator flags any signal or cell you forgot to update.
- **Rescue unmapped signals.** If several unmapped signals point the same way (say, three people asking for offline mode), add a theme for them, re-tag and rebuild.
- **Cut the data by segment.** Make a copy of `themes.json` with only some interviews (for example churned users only, or one market) and build a second report to compare with the full one.
- **Anonymise for wider sharing.** Work on copies of `themes.json` and the transcripts. Remove the `participant` fields and identifying `role` details. Rename any `source_file` that contains a name (`I09-ben-hartley.md` → `I09.md`) and rename the transcript copy to match. Replace names inside quotes with `[name]`, in both the quotes and the transcript copies, so the quote check still passes. Then rebuild with `--transcripts-dir` pointing at the anonymised copies. The report falls back to interview IDs.
- **Audit the scoring.** Every cell has a written rationale in `themes.json`. Sort `signals.csv` by the score column (`severity` or `strength`), or ask the agent "show me every 5 and why", to challenge scores before you present them.
- **Analyse in a spreadsheet.** Open `signals.csv` to pivot themes against interviews, count quotes per theme, or filter by score.
- **Feed other work.** Ask your agent to turn `themes.json` into problem statements, "How might we…" questions, a prioritised opportunity list, persona notes, a quote wall for a workshop or slides for a readout. Every claim stays traceable to a signal ID and a timestamp.
- **Track change over time.** Run the same taxonomy on a later round of interviews and compare Theme Scores to see whether a fix actually moved the needle.

## Limits

- **Scores are judgement, not measurement.** Each cell score is the model's reading of one person's quotes on one theme. The written rationale lets you challenge it; review the 5s before you present.
- **The quote check proves a quote exists, not that it is tagged to the right theme.** Read the theme list and a sample of tagged quotes.
- **Cost and time grow with the transcripts.** The agent reads every transcript in full; long studies take longer and use more tokens.
- **Transcripts go to the model your agent uses.** Check participant consent and your organisation's rules before running it on real interviews, and anonymise when in doubt.
- **One study at a time.** It is not a research repository and does not tag research across studies.
- **Small studies give leads, not patterns.** It runs on fewer than 5 interviews, but then a theme can rest on a single person.

## Install

Works with any agent that reads `SKILL.md` folders (Claude Code, Codex, GitHub Copilot and others). The skill lives in the `theme-explorer` folder of the [product-tools](https://github.com/adamwaliszewski/product-tools) repository.

1. Download the repository: `git clone --depth 1 https://github.com/adamwaliszewski/product-tools.git`
2. Copy `product-tools/theme-explorer` into your agent's skills folder, for example `~/.claude/skills/theme-explorer` or the project-level skills folder your agent reads.

Requirements:

- **Python 3.8+** to build the report. No other packages are needed.
- **`jsonschema`** (optional). If installed (`pip install jsonschema`), the build also checks `themes.json` against `references/themes.schema.json`.
- A browser to open the report.

Then ask your agent something like:

> Analyse the interview transcripts in `research/round-3/` and build a theme explorer. Focus on what people need from onboarding.

Transcripts can be Markdown or plain text. Timestamps such as `[06:42]` make quotes easier to trace but are optional; the agent falls back to line or paragraph references.

## Folder contents

```
theme-explorer/
├── SKILL.md                     Instructions the agent follows
├── README.md                    This file
├── LICENSE                      MIT
├── CHANGELOG.md                 Version history
├── .gitattributes               Keeps line endings as LF on every OS
├── docs/
│   ├── preview.png              Screenshot of the example report
│   ├── report-theme.png         A theme opened, with all its quotes
│   └── report-quote-trail.png   One person's quotes with source details
├── assets/
│   └── report-template.html     Fixed report template (edit this, never a generated report)
├── scripts/
│   └── build_report.py          Validates the dataset, computes scores, writes the outputs
├── references/
│   ├── scoring-rubric.md        The 1/3/5 scale (severity and strength), Theme Score and tie-break rules
│   ├── data-schema.md           Field-by-field reference for themes.json
│   └── themes.schema.json       JSON Schema for themes.json
└── examples/
    ├── transcripts/             12 fictional interviews (made-up app "ExampleFit")
    ├── sample-data.json         The resulting themes.json
    ├── sample-report.html       The resulting report
    ├── signals.csv
    └── unmapped-signals.md
```

## About the example

The example study is about **ExampleFit**, a made-up home-workout subscription app where many paying users cancel within three months. Its focus is pain points: why people cancel early. The 12 interviews (retained, at-risk and churned users), the participants and everything that happens to them are fictional and were written as demo data. The example shows 151 signals (147 mapped to themes, 4 unmapped), 9 themes, multi-label signals and both tie-break rules. Real third-party products (such as phones, watches, app stores and music services) are mentioned only as everyday context and are not part of the findings about any real company.

## Author

Built by **Adam Waliszewski**, pharmacist turned data product leader · [adamwaliszewski.com](https://adamwaliszewski.com). I built it so product decisions rest on what users actually said, without waiting days for a synthesis.

MIT License, see [LICENSE](LICENSE). Version history in [CHANGELOG.md](CHANGELOG.md).
