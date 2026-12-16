# Scoring rubric — theme-explorer

Version: **1.1** (2026-12-10)

This file is the single source of truth for cell scoring. Edit it to change the rubric without touching `SKILL.md` or `scripts/build_report.py`.

## The scale: 1 / 3 / 5

The numbers are always 1, 3 and 5. How you read them depends on the study's focus (agreed in Step 1 of `SKILL.md` and stored as `meta.focus` and `meta.scale` in `themes.json`).

### Severity reading (`scale: "severity"`, the default)

Use for a pain-type focus: pain points, problems, frustrations, barriers, reasons for leaving.

| Score | Label | Meaning | Typical cues |
|---|---|---|---|
| **1** | Minor friction | Mentioned casually, low weight | Passing remark, neutral tone, easy workaround, "a bit annoying" |
| **3** | Moderate issue | Clearly called out as a problem | Explicit complaint, describes time or effort lost, mentioned with some emphasis |
| **5** | Severe / blocking | Stops them or causes real frustration | Strong emotional language, raised repeatedly or unprompted, prevents completing work, mentions considering alternatives or giving up |

### Strength reading (`scale: "strength"`)

Use for any other focus: needs, motivations, feature requests, behaviours, or open themes with no fixed focus. The score says how strongly this theme shows up for this person, not whether it's good or bad.

| Score | Label | Meaning | Typical cues |
|---|---|---|---|
| **1** | Passing mention | Touched on, low weight | Said once in passing, hedged ("I guess", "maybe"), only when prompted, no example |
| **3** | Clear signal | Plainly part of their account | Stated directly, backed by a concrete example or habit, some emphasis |
| **5** | Strong / central | A defining part of how they think or act | Raised unprompted or more than once, strong language, drives real decisions (what they pay for, choose, stop or change), they'd act on it now |

For a mixed focus (for example "needs and pain points"), pick one reading for the whole study and say which in `meta.focus`. Don't mix the two readings in one dataset: the Theme Score adds cells together, so they must mean the same thing.

These are the same three tiers as a plain 1/2/3 ladder, relabelled 1/3/5 so the wider gaps are easier to see at a glance in the report (the cell colour — light to dark blue — scales off this number).

## What gets scored: the cell, not the quote

A **cell** is one interview's full set of quotes for one theme. Score the **cell as a whole**, not each quote individually:

1. Gather every quote from this interview tagged with this theme.
2. Read them together, in order, as that person's account of this one topic.
3. Assign **one holistic score (1, 3, or 5)** for the cell, based on the overall severity (or strength) the quotes add up to — not a formula, not an average, not "pick the worst quote's score".
4. Write a **one-line rationale** explaining the score, citing what in the quotes drove it.

Example: an interview has three quotes about an app's activity sync — runs missing from the weekly view, a whole race week lost, and a rival app kept on the phone "just in case". Read together, that's a 5 ("Severe / blocking") with a rationale like *"Data lost repeatedly, keeps his own records and says one more loss will end it — this is blocking, not just annoying."* It is not "three quotes, so multiply" or "highest single quote severity."

Strength example: with a focus on motivations, a person who says once, when asked, that streaks are "quite nice" is a 1 for "Streaks keep me going". A person who brings up their streak three times unprompted and says they worked out with a fever to keep it is a 5.

**Who assigns the score:** the AI agent running this skill, reading the cell's quotes in context, as part of the Score step in this skill's workflow (see `SKILL.md`). It always writes the rationale — never leave `rationale` blank.

**When torn between two levels:** pick the lower one, and say so in the rationale (e.g. *"Borderline 3/5 — leaning 3 because they didn't describe a concrete consequence."*).

A signal with **no theme label** (`unmapped: true`) never gets a score — it isn't part of any cell.

## Theme Score (the ranking number)

```
Theme Score (for one theme) = sum of that theme's cell scores, across every interview that has one
```

So if three interviews mention "Workouts repeat" with cell scores 5, 3, and 5, the Theme Score is 13. This rewards themes that are both *severe* (or *strong*) and *widespread* — one severe mention alone (a 5) won't outrank a theme five people rate moderate (5 × 3 = 15).

Two supporting numbers are also computed, so people can see why a theme ranks where it does:

- **Mentions** — number of interviews with a cell for this theme.
- **Average score** — Theme Score ÷ mentions.

## Ranking and ties

Themes are sorted in the report by Theme Score, highest first. If two themes tie on score:

1. The one mentioned by **more interviews** ranks higher (a topic five people called moderate beats one person calling it severe, even at the same total).
2. If still tied, sort **alphabetically** by label, just so the order is stable and reproducible rather than arbitrary.

## Where this is visible

The HTML report's footer always shows the 1/3/5 colour legend (with the severity or strength labels, following `meta.scale`) and a one-line version of the Theme Score formula, so a reader with no access to this file can still make sense of the matrix. This file remains the canonical, detailed version — if the two ever disagree, this file wins.
