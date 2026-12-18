# File format

The contract for a Persona+ folder. Read it before the first edit of a session. `scripts/persona.py check` enforces it.

## The folder

```
<personas-home>/
  p1-<slug>/
    AGENTS.md       # what lives where and the rules for agents (written once by `new`)
    PERSONA.md      # the persona, for agents using it: story and claims. Lean on purpose.
    RESEARCH.md     # everything behind it: studies, evidence, plan, image prompts, change log
    persona.html    # for people: two screens, generated from both (never edit)
    img/            # images, for people (agents don't open them)
```

PERSONA.md and RESEARCH.md together are the source of truth. The script rewrites both in canonical form, and rebuilds `persona.html`, on every `new`, `build` and `apply`.

**Why two files.** Agents that use the persona (design, copy, priorities) need the claims and their status, not the quotes. Keeping evidence, research admin and history in RESEARCH.md keeps PERSONA.md small: in the bundled example, about 2,300 tokens against about 5,100 for RESEARCH.md.

**No copies of research.** Recordings, transcripts and exports stay where the team keeps them. RESEARCH.md › Studies says what each study was and where its originals are; each quote says who, when and where in the original (timestamp, page, row).

## PERSONA.md

```markdown
---
schema: persona-plus/3
id: P1
name: Mia
title: The squeezed home exerciser
product: ExampleFit, a home-workout app (fictional)
segment: Who is in this group, in one sentence.
decision: The decision(s) this persona should inform.
access: Internal working tool. Contains research data (names, verbatim quotes). Share only within the team.
created: 2026-11-21
updated: 2026-11-26
hash: (written by the script)
---

# P1 · Mia: The squeezed home exerciser

> (notes for readers, written by the script)

## Story
## Job & goals
### Main job
### Desired outcomes
### How they want to feel
## Pains
## Pain moments
## Behaviours
## Context
## Related personas      (optional)
## Retired claims        (written by the script)
```

Lines starting with `>` are notes for readers; the script rewrites them.

### Story

```markdown
## Story

Three to five sentences that tell the persona's story. Only restates claims; never adds new facts.

- quote: EV-0012 · "A signature quote, verbatim from that evidence item."
- built from: P1-JOB-01, P1-PAIN-03, P1-CTX-01
```

The story is the highlight of the persona screen in persona.html. The signature quote opens in the side panel from the "In their words" chip under it.

### Claims

```markdown
- **P1-PAIN-03** · confirmed · 2026-11-24 · A missed day wipes the streak, which feels like being told off.
  - for: EV-0021, EV-0022, EV-0040
  - against: EV-0051
```

- The line is `- **ID** · status · latest evidence · statement`. Status and date are **computed by the script**. In a draft, write `- **ID** · ? · ? · statement` (or `- **ID** · statement`).
- Fields on indented lines: `for` and `against` (evidence IDs in RESEARCH.md), `basis` (required for guesses: where the guess comes from), plus the section fields below. `override` and `retired` are written by the script.
- **IDs**: `<persona id>-<CODE>-<two digits>`. Stable forever: never renumber or reuse. `persona.py next-id <folder> PAIN` gives the next one. The number is an address, not a rank.
- **Order**: within a part, the most important claim comes first. This is also the order on the page. New claims go last; only a `move` in a proposal changes the order.
- **Statements**: one idea, one sentence, about the user, not the product. See [persona-model.md](persona-model.md).
- A claim can have both evidence and a `basis` (e.g. a proto-persona point that research now backs); the evidence panel shows the basis under "Also based on".

| Section | Code | What goes in | Extra fields |
|---|---|---|---|
| Job & goals · Main job | `JOB` | The one job the user is trying to get done. Exactly one. | |
| Job & goals · Desired outcomes | `OUT` | How they judge success | |
| Job & goals · How they want to feel | `FEEL` | The emotional and social side of the job | |
| Pains | `PAIN` | What blocks, slows, frustrates or risks the job | |
| Pain moments | `MOM` | 2–4 concrete scenes where it hurts most | `title`, `scene` (2–4 sentences), `pains` (PAIN IDs) |
| Behaviours | `BEH` | What they do today, workarounds, their words | `term` (optional): a word they use; the statement says what they mean |
| Context | `CTX` | Who, where, when, with what, under which constraints | |

### Status and the icon

Status is set **by rule**, from the evidence. No confidence scores.

| Evidence linked to the claim | Status | Icon in persona.html |
|---|---|---|
| No `for` | `guess` | Dashed circle with "?"; the panel shows the basis and, if there are any, the contradicting quotes |
| `for` from 1–2 distinct sources, or any number with an `against` | `signal` | Solid circle with a tick; the panel shows "Signal", the sources for and against, the date of the latest evidence and the quotes |
| `for` from 3+ distinct sources and no `against` | `confirmed` | Same icon; the panel says "Confirmed" |

There are no hover tooltips. Clicking an icon (or Enter on it) opens the **evidence panel** on the right: the statement, its status, the basis, and every supporting and contradicting quote with its trace (source · date · where, study, note, EV ID). `persona.html#ev=P1-PAIN-03` opens the page with that panel open.

- A **distinct source** is a distinct `source` value on the evidence (one person, one survey, one ticket export). Five quotes from one interview count once.
- **Latest evidence** = the latest date of any evidence linked to the claim. A claim with no evidence has none.
- **Quotes are checked.** `check`, `proposal` and `apply` look up each quote in the text files under Plan › Read and warn when one isn't there word for word, or when two source names look like the same person. They also warn when the quote is in another person's file, if file names carry the source's name. A match proves the words, not that they support the claim. Recordings, PDFs and other formats can't be searched; check those by hand.
- Dates are shown, never used to flag staleness. Whether old means wrong is the team's call.
- For contradicted claims, the panel lists the contradicting quotes under "Contradicting evidence".
- A human can **override** the rule for one claim, with a reason, through a proposal. A claim nothing supports stays a guess. The file then shows `- override: confirmed — reason (by Sam, 2026-11-26)`.

### Retired claims

Claims that are no longer true move to `## Retired claims` with `- retired: YYYY-MM-DD — reason`. They stay so old citations still resolve; agents don't cite them as current.

### Related personas

```markdown
- P2 · The family organiser · buyer ↔ user · ../p2-family-organiser/PERSONA.md
```

## RESEARCH.md

```markdown
# P1 · Mia: research

## Studies
## Evidence
## Plan
### Sources
### Backlog
### Folders
### Read
## Images
## Change log
```

### Studies

What research was done, so anyone can trace a quote back to its origin.

```markdown
- **S1** · interview · Home-workout interviews, November 2026 · 2026-11-10 to 2026-11-26
  - who: 12 subscribers (retained, at risk and churned), 15-minute remote interviews by the product team
  - originals: Team research drive › User interviews › 2026-11 (recordings and transcripts, named I01–I12)
  - note: optional
```

- Line: `- **S<n>** · type · name · when`.
- `type`: `interview`, `ticket`, `analytics`, `survey`, `sales_call`, `usability_test`, `review`, `social`, `other`.
- `who`: participants or sample, and who ran it. `originals`: where the full material is kept (a path, a URL, or a description). Don't copy the material into the persona folder.

### Evidence

```markdown
- **EV-0012** · S1 · I03 Sofia Marquez · 2026-11-19 · 04:15
  > Verbatim text from the source.
  - note: optional, e.g. "said what she'd do, not what she did"
```

- Line: `- **EV-NNNN** · study · source · date · where`, then the quote on `  >` lines.
- `source`: the person or document, written the same way every time. It drives the distinct-source count.
- `where`: the place in the original: a timestamp, page, question or row. `—` if none.
- `quote`: verbatim for qualitative sources; for numbers, the finding with the number and sample size.
- Team knowledge is not evidence: it is a guess's `basis`.
- Evidence doesn't list its claims; claims point at it. Grep an `EV-` ID in PERSONA.md to find where it's used.

### Plan

```markdown
### Sources

- interview · have · 12 interviews, Nov 2026
- analytics · missing

### Backlog

- **RQ-01** · high · Do restarts fail because of the streak, or because of the plan?
  - settles: P1-PAIN-03, P1-FEEL-02
  - method: 5 interviews with lapsed users

### Folders

- ../../research/inbox/

### Read

- ../../research/inbox/I10-hana-sato.md · 2026-11-26
```

- Sources: `type · state · note`, state `have`, `partial`, `missing` or `planned`.
- Backlog: `- **RQ-NN** · priority · question` (`high`, `medium`, `low`) with `settles` and `method`.
- Folders: research folders to watch, relative to the persona folder. `persona.py scan` lists files in them that aren't under Read.
- Read: research files already read into the persona, with the date. `apply` adds the proposal's `files`.

### Images

```markdown
- character sheet: Fixed appearance description, repeated in every prompt.
- guardrails: Style rules and the synthetic-image statement.

- **IMG-PORTRAIT** · portrait · — · img/img-portrait.png
  - prompt: What the image shows, in words.
- **IMG-SCENE-01** · scene · P1-MOM-01 · none
  - prompt: ...
  - outdated: yes
```

- Line: `- **ID** · kind · moment · image path` (`none` until made). One portrait; one scene and one POV per pain moment.
- **Images are files under `img/`**: no `data:` URIs, no URLs. Nothing an agent reads carries image data.
- The prompt is also the description: it says in words what the image shows.
- `outdated: yes` is set by `apply` when the moment changed after the image was made.
- `persona.py prompts <folder> [ID]` prints the full prompt to paste. See [image-prompting.md](image-prompting.md).

### Change log

Written by the script; never by hand. Accepted changes only, newest first.

```markdown
### #2 · 2026-11-26 · Interviews I10–I12

By agent, approved by Sam. One-sentence summary.

- **add** P1-PAIN-09 + EV-0061: rationale
- **support** P1-OUT-02 + EV-0062: rationale
- **status** P1-OUT-02: signal → confirmed
```

## Editing rules

| What | How |
|---|---|
| Claims, evidence, studies | Only through a proposal: `proposal` (preview) → human decides → `apply`. |
| Story, related personas, frontmatter text (PERSONA.md); Plan and Images (RESEARCH.md) | Edit directly, then `persona.py build`. |
| A hand edit to claims, evidence or studies | `build` refuses it (the `hash` no longer matches). Undo it and write a proposal, or, if the human agrees, record it with `build --summary "why" --author NAME`. |
| Change log, persona.html | Never by hand. |

## persona.html

Two screens, generated by `build`, for people only:

1. **Persona** (`#persona`): left half with a large 4:5 portrait beside the name and role (a long name goes under a smaller portrait), then the **story** as the highlight (signature quote in the panel from "In their words"). Context claims show as a list only when there is no story yet, since the story restates them; on the right the main job, then a 2×2 grid of pains, outcomes, feelings and behaviours.
2. **Moments** (`#moments`): the two pain moments side by side, each with its scene image (made at 3:2, shown cropped to 2:1; every real image carries a small, quiet "AI-generated" tag), the **scene as the main text**, an "In their words" chip (opens all its evidence in the panel; shown only when the moment has evidence) and its linked pains.

An image slot without an image shows a small, muted **No image yet** note: **Copy prompt** (character sheet + prompt + guardrails, as `persona.py prompts` prints it) and **view** (the prompt in the side panel, with the file name to save it as). The scene note also offers the POV prompt while the POV image is missing. `build` picks up a file saved as `img/<id>.png` (or .jpg/.webp) and records it in RESEARCH.md › Images. An outdated image keeps a "copy new prompt" link on its badge. The notes are hidden in the PNG export.

To keep it to two screens, each part shows its **first** claims in PERSONA.md order, whatever their status: people decide what matters most, and the icon shows how well each statement is backed. Limits: 3 context (only without a story), 3 outcomes, 3 feelings, 4 pains, 3 behaviours, 2 moments (`SHOW` in `persona.py`). The footer says how many are shown and points to PERSONA.md for all of them. Each statement has the two-state icon: click it for the evidence panel. POV images appear as an inset on the scene only once they exist. `#x-persona` and `#x-moments` show one screen at 1600×900 for the PNG export (the evidence panel is hidden there).

## Change proposals

In `update`, agents write `proposal-YYYY-MM-DD.json` in the persona folder:

```json
{
  "schema": "persona-plus-proposal/3",
  "persona": "P1",
  "date": "2026-11-26",
  "author": "agent",
  "batch": "Interviews I10–I12",
  "summary": "One sentence.",
  "files": ["../../research/inbox/I10-hana-sato.md"],
  "studies": [
    { "id": "S2", "type": "survey", "name": "December user survey", "when": "2026-12-01 to 2026-12-04",
      "who": "412 active users", "originals": "Survey tool › December 2026 export" }
  ],
  "evidence": [
    { "id": "EV-0061", "study": "S1", "source": "I10 Hana Sato", "date": "2026-11-24", "where": "06:12", "quote": "..." }
  ],
  "changes": [
    { "cid": "C1", "op": "add", "claim": { "id": "P1-PAIN-09", "statement": "..." }, "evidence": ["EV-0061"], "rationale": "..." },
    { "cid": "C2", "op": "support", "claim": "P1-OUT-02", "evidence": ["EV-0062"], "rationale": "..." },
    { "cid": "C3", "op": "contradict", "claim": "P1-BEH-03", "evidence": ["EV-0063"], "rationale": "..." },
    { "cid": "C4", "op": "modify", "claim": "P1-PAIN-03", "set": { "statement": "..." }, "evidence": ["EV-0064"], "rationale": "..." },
    { "cid": "C5", "op": "retire", "claim": "P1-CTX-04", "rationale": "..." },
    { "cid": "C6", "op": "move", "claim": "P1-PAIN-09", "before": "P1-PAIN-04", "rationale": "..." },
    { "cid": "C7", "op": "override", "claim": "P1-FEEL-02", "status": "confirmed", "by": "Sam", "rationale": "..." }
  ]
}
```

- `studies`: only new studies (`next-id <folder> S`). Existing ones can't be changed. Use one again only if its name, dates and participants still fit the new evidence; otherwise add a study ("November interviews, round 2"). New evidence can point at a new or an existing study.
- `add`: `claim` has `id` and `statement`, plus `basis` (if it has no evidence), `term`, or `title`/`scene`/`pains` for moments.
- `modify` may change `statement`, `basis`, `term`, `title`, `scene`, `pains`. If the claim would mean something different, `retire` it and `add` a new one.
- `move` puts a claim right before another one of the same part. `proposal` shows which claims enter the page and which drop off; those stay in PERSONA.md. A claim added in the same proposal can be moved by a later change.
- `override` with `"status": null` removes an override.
- New evidence that no accepted change uses is dropped, and so is a new study that no kept evidence uses.
- `files`: the research files read for this batch, including ones that changed nothing; `apply` adds them to Plan › Read.
- `apply` needs `--approved-by`. When some changes are rejected, the log doesn't reuse `summary`, as it may describe them; pass `--summary` for the accepted ones.
- `persona.py proposal <folder> <file>` previews every change with the status it would cause. `persona.py apply <folder> <file> --accept C1,C2 --approved-by NAME` (or `--accept all`) applies the accepted ones, adds a change log entry and rebuilds persona.html. Delete the proposal file afterwards.
