---
name: transcript-cleanup
description: Clean up an auto-generated meeting or interview transcript (VTT or DOCX export from Teams, Zoom, Google Meet or speech recognition software) into readable Markdown. Fixes names, terms and acronyms against the user's own glossary, joins subtitle fragments into speaker turns, adds a summary box, keeps the speakers' own words, and asks the user about anything unclear. Use when the user says "clean up this transcript", "fix the transcript", "format this transcript", "tidy up the meeting transcript", or points at a .vtt or .docx transcript.
metadata:
  author: Adam Waliszewski
  website: https://adamwaliszewski.com
  version: 1.0.0
---

# Transcript Cleanup

By Adam Waliszewski · [adamwaliszewski.com](https://adamwaliszewski.com)

Turns an existing, auto-generated transcript into clean Markdown: correct terms, clear speakers, useful timestamps and a summary box. It cleans; it does not summarise or rewrite. It does not transcribe audio or video.

## Step 1: Find the transcript

Supported formats:

- **VTT** (WebVTT subtitles): timestamps, `<v Speaker>` voice tags or `Speaker:` labels, speech split into short cues
- **DOCX**: Word exports from Teams, Zoom, Google Meet and similar

If the user doesn't name a file, ask which one. Never modify the original.

## Step 2: Find the glossary

Look in this order and use the first one found:

1. A path the user gives in the request
2. A pointer in the project's `AGENTS.md` or `CLAUDE.md`, e.g. `Transcript glossary: docs/glossary.md`
3. `glossary.md` in the transcript's folder or the project root (the folder that holds the project's `AGENTS.md` or `CLAUDE.md`, otherwise the folder you are working in)
4. Otherwise, ask the user whether they have one. If not, go to Step 3

The format is described in `references/glossary-template.md`:

- A table with three columns: **Term** (correct spelling), **Means** (a few words) and **Heard as** (known mis-transcriptions)
- `Spelling:` line: British or American English for the whole transcript
- `Leave as is:` line: ordinary words never to change

Read **Means** to decide whether a word in the transcript is the term or ordinary language (e.g. "Health" the app vs "health").

## Step 3: Build the glossary (first run only)

If there's no glossary, offer to build one before cleaning. Ask for a few documents that use the team's vocabulary:

- a research plan or discussion guide
- product documentation, a website page or a leaflet
- UI screenshots (exact names of menus, buttons and features)
- a list of participants and attendees, so names are spelled right

Draft rows from these, add terms spotted in the transcript (capitalised words, acronyms, words spelled several ways, words that look misheard), and show the draft. Save it (by default as `glossary.md` in the project root, starting from `references/glossary-template.md`) only after the user confirms or edits it. If the user declines, clean without a glossary: formatting and obvious errors only.

## Step 4: Parse

### VTT

- Drop cue IDs and the `WEBVTT` header; keep each cue's start time
- Take the speaker from the voice tag or label; strip formatting tags
- Join consecutive cues from the same speaker into one turn. The turn's timestamp is its first cue's start time
- Subtitle fragments are unreadable on their own: always reassemble them into sentences

### DOCX

Exports differ by tool (Teams: speaker name and timestamp above each block; Zoom: inline labels). Inspect the layout before parsing, then extract speaker, timestamp and text per turn.

If the agent can't read DOCX directly, ask the user for a VTT export instead.

## Step 5: Clean

Work through the whole transcript; don't skip sections.

### Glossary terms

- Replace every **Heard as** variant with the **Term**, where the context matches **Means**. A case-only fix ("coach ellie" → Coach Ellie) counts as a correction. Apply it to written text the speaker reads out or quotes, too
- **Acronyms**: if **Means** is the full form, add it in brackets on first use only: `HIIT (high-intensity interval training)`
- **Old names**: if **Means** says "old name of X", keep the speaker's word and add `[now X]` on first use only
- Never change words on the **Leave as is** line

### Speech recognition errors

Fix words that are clearly misheard from context, even if not in the glossary. If you're not sure, keep your best guess, mark it `[unclear: guess]` and add it to the clarification list (Step 9). Use `[inaudible]` when nothing can be made out. Never guess silently.

### Style

- **Keep the speaker's voice.** "So basically what this does is…" stays conversational. Fix terms, errors and punctuation, not style
- **Fillers and false starts:** remove mechanical stutters ("I I"), repeated words and false starts. Keep "um" or "hmm" only where the hesitation matters: a pause before a hard answer or a change of mind, not a habit
- **Numbers:** digits for 10 and above, money, percentages and dates (15 minutes, 800 steps, 40%); words for one to nine and for spoken times ("half twelve"). Ratings and short answers follow the same rule ("a 10", "15.")
- **Spelling:** follow the glossary's `Spelling:` line; if there's none, match the transcript's dominant spelling
- **No invented content:** don't add words, reactions (`[laughs]`) or meaning that isn't in the source

## Step 6: Label speakers

- Each turn: `**[MM:SS] Name:** text` (use `[H:MM:SS]` for meetings over an hour)
- Unify forms of one name ("Sam", "Sam P", "SP") into the fullest real name, and drop tool labels such as `(Guest)` or `(External)`
- Keep a list of speakers in order of first appearance

If speaker labels are missing, use `Speaker 1`, `Speaker 2`, … and ask the user who is who in Step 9.

## Step 7: Write the summary box

```markdown
> [!NOTE] Meeting Summary
> **Date:** YYYY-MM-DD
> **Duration:** MM:SS
> **Attendees:** Name 1, Name 2
>
> **Topics Covered:**
> - Topic — one-line description
```

- **Date:** from file metadata, the filename or the content. If unknown, ask
- **Duration:** from the start of the first cue to the end of the last one, rounded to the nearest second. Without timestamps, estimate at ~150 words per minute and say it's an estimate
- **Attendees:** everyone who speaks, in order of first appearance
- **Topics Covered:** 3–7 main topics, factual, no opinions. A topic can group several of the `###` headings from Step 8

## Step 8: Assemble and save

```markdown
# [Title from the content, e.g. "ExampleFit Interview — Maya Chen"]

> [!NOTE] Meeting Summary
> …

---

## Transcript

### [Topic heading]

**[00:00] Name:** …
```

- Add `###` topic headings at clear topic changes (for meetings over about 10 minutes)
- If no clear title emerges, use the source filename
- Save to `transcripts/<source-name>_cleaned.md` in the source file's folder (create `transcripts/` if needed), unless the user names another location

## Step 9: Clarify

List everything you couldn't resolve, numbered, with timestamp, quote and best guess:

```
1. [12:32] "I actually like jest, the one who does most of my workouts" → Jess (an instructor's name)?
2. [08:24] "the mule ideas I've never really opened" → meal ideas (a feature)?
```

Ask the user to answer by number in one message. Then:

- Apply confirmed answers everywhere they occur
- Leave anything the user isn't sure about marked `[unclear: …]`
- Propose glossary rows for confirmed terms that will come up again (names, features, jargon, not ordinary words; skip well-known third-party names such as Slack unless they are misheard often). Show them as a table and write to the glossary only after the user approves

Skip this step if nothing is unclear.

## Step 10: Report back

- Where the file was saved
- Number of speakers and turns
- Approximate number of corrections, by kind (terms, numbers, fillers…)
- Passages still marked `[unclear]` or `[inaudible]`
- Word count of the transcript text (without the summary box) and reading time (~250 words per minute)
- Glossary rows added, if any

## Gotchas

- **Several meetings in one file.** Long gaps in timestamps or new introductions halfway through: tell the user and ask whether to split
- **Over-correction.** A word that sounds like a term isn't always the term. Check **Means** and the context; when in doubt, ask
- **Names are the most common error.** Check every name against the glossary and the attendee list
- **Don't summarise.** The output is the full conversation. The only summary is the box at the top

## Example

`examples/` holds a complete run on a fictional interview: the raw export (`2026-11-18-maya-chen-interview.vtt`), the glossary as it stood after the clarification round (`glossary.md`), the clarification round (`clarifications.md`) and the result (`transcripts/2026-11-18-maya-chen-interview_cleaned.md`). Read the result before writing your first cleanup, to match its format and tone.
