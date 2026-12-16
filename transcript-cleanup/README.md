# Transcript Cleanup

![Before and after: five raw VTT fragments with misheard words become one clean, timestamped turn](docs/preview.png)

Auto-generated transcripts garble names and jargon and chop speech into fragments, so you can't quote them without checking every line. Transcript Cleanup is an agent skill that turns a Teams, Zoom or Meet export into clean, quotable Markdown: correct terms from a glossary you own, one timestamped turn per speaker, and a short summary box. It never guesses silently: anything unclear is marked and asked about.

In the shipped example, 447 subtitle fragments with about 60 planted errors (misheard terms, numbers as words, fillers) become 84 readable turns.

By **Adam Waliszewski** · [adamwaliszewski.com](https://adamwaliszewski.com)

## Why use it

Fixing auto-generated transcripts by hand takes ages, and a plain "clean this up" prompt to an AI quietly rewrites or guesses. This skill is different:

- **A glossary you own and grow.** Terms are corrected against your own plain-text glossary, so "eggs ample fit" becomes ExampleFit every time. After each cleanup you approve new terms, so later cleanups need fewer questions.
- **No silent guessing.** Unclear passages are marked `[unclear]` in the text, and the agent asks you about them in one short clarification round before it finishes.
- **Your words stay yours.** It is a cleanup, not a summary or a rewrite. Errors, formatting and stutters are fixed; the speaker's own words and voice stay, so you can quote them.
- **The original is never touched.** The cleaned version is always a new file, with a timestamp on every turn, so anyone can check a quote against the source.
- **A summary box and consistent names.** A summary box shows the date, duration, attendees and topics, and speaker names and format are consistent across meetings, so a set of transcripts is easy to search and compare.

## Who it's for

Anyone who often meets and records people talking about a similar area, and needs transcripts they can quote, search or share. For example, user interviews, customer and stakeholder calls, team meetings or expert conversations, especially where names, product terms and jargon keep coming up.

**Not for:** transcribing audio or video (you need an existing transcript), or writing minutes or summaries.

## What you get

| Output | What it is |
|---|---|
| `transcripts/<name>_cleaned.md` | The cleaned transcript, saved in a `transcripts/` folder next to the original. The original file is never changed. |
| Clarification list | A short numbered list in the chat of everything the agent wasn't sure about, each with a timestamp, a quote and its best guess. |
| `glossary.md` | Your terminology file. Created on the first run from your documents, then extended after each cleanup, but only with terms you've approved. |

**Before**: the raw export, in 2–3 second fragments (`examples/2026-11-18-maya-chen-interview.vtt`):

```
17f0f2c1-f6b4-59af-b882-a627f3a3a380/27-0
00:02:54.360 --> 00:02:56.862
<v Maya Chen (Guest)>Then I opened the app and it</v>

17f0f2c1-f6b4-59af-b882-a627f3a3a380/27-1
00:02:56.912 --> 00:02:58.320
<v Maya Chen (Guest)>was "full body burn".</v>

17f0f2c1-f6b4-59af-b882-a627f3a3a380/27-2
00:02:58.370 --> 00:02:59.779
<v Maya Chen (Guest)>Which, I'm pretty sure,</v>

17f0f2c1-f6b4-59af-b882-a627f3a3a380/27-3
00:02:59.829 --> 00:03:01.966
<v Maya Chen (Guest)>was the third time that month.</v>
```

**After** (`examples/transcripts/2026-11-18-maya-chen-interview_cleaned.md`):

```markdown
# ExampleFit Interview — Maya Chen

> [!NOTE] Meeting Summary
> **Date:** 2026-11-18
> **Duration:** 15:34
> **Attendees:** Sam Patel, Maya Chen
>
> **Topics Covered:**
> - Getting started — back pain from working at home, and a strong first two months with the app
> - A workout on repeat — the same "Full Body Burn" sessions led to less effort and one skipped day
> - …

---

## Transcript

### Getting started

…

### A workout on repeat

…

**[02:52] Sam Patel:** And then?

**[02:54] Maya Chen:** Then I opened the app and it was "Full Body Burn". Which, I'm pretty sure, was the third time that month. I literally know it by heart. …
```

"Maya Chen (Guest)" becomes Maya Chen, "full body burn" is corrected from the glossary, and the cue IDs and millisecond timings are reduced to one timestamp per turn.

The summary box uses the `> [!NOTE]` callout syntax, which Obsidian and GitHub render as a highlighted box. Elsewhere it shows as a normal quote block.

## How it works

You point your agent at a transcript and ask it to clean it up. In short, the skill (full detail in `SKILL.md`):

1. **Find the transcript.** A VTT file or a DOCX export from Teams, Zoom, Google Meet or similar. If you don't name one, the agent asks.
2. **Find the glossary.** See [Where the glossary lives](#where-the-glossary-lives). If there isn't one yet, the agent [builds one with you](#building-it-the-first-time) before cleaning.
3. **Parse.** VTT files split speech into 2–3 second fragments; the agent joins them back into one turn per speaker. DOCX exports differ between tools, so the agent checks the layout before reading it.
4. **Clean.** Terms are corrected against the glossary, other misheard words are fixed from context, acronyms in the glossary are spelled out on first use, numbers of 10 and above are written as digits, and stutters and false starts are removed. Passages that can't be made out are marked `[inaudible]`, and uncertain guesses are marked `[unclear: guess]`.
5. **Label speakers.** Every turn starts with its timestamp and speaker: `**[02:54] Maya Chen:**`. Different forms of one name ("Sam", "Sam P", "SP") become one, and tool labels such as "(Guest)" are dropped.
6. **Add the summary box.** It gives the date, duration (from the timestamps), attendees in the order they first speak, and the 3–7 main topics.
7. **Write the file** to `transcripts/<name>_cleaned.md` next to the original (or wherever you ask), with topic headings for longer meetings.
8. **Ask, then report back.** You get the clarification list (see [Clarifying what's unclear](#clarifying-whats-unclear)), followed by where the file is, how many corrections were made, the word count and the reading time.

### Design principles

Each principle is a product decision with a cost:

- **The glossary is your file, and it grows only with terms you approve.** The first run takes longer, but each cleanup after that needs fewer questions.
- **Uncertain passages are marked and asked about in one round.** It adds a step, but nobody quotes a guess as if it were certain.
- **Clean, don't rewrite.** "So basically what this does is…" stays conversational; it doesn't become "This feature enables…". The text stays longer than a summary, and the words stay the speaker's.
- **The original stays untouched, and every turn has a timestamp.** You get a second file, and every quote can be checked against the source.
- **One file, one meeting.** If an export contains several sessions (long gaps, new introductions halfway through), the agent tells you and asks whether to split it.

## The glossary

The glossary is what turns a generic cleanup into one that knows your product, your team and your jargon. It's a plain Markdown file, so anyone can read and edit it.

### Format

An illustrative glossary (the HIIT and FitPal rows show the acronym and old-name rules):

```markdown
# Glossary

Spelling: British English

| Term | Means | Heard as |
|---|---|---|
| ExampleFit | the home-workout app being studied | example fit, eggs ample fit |
| Coach Ellie | the app's AI coach | coach elly, coach ellie |
| Health | Apple's Health app (only when it means the app) | health |
| HIIT | high-intensity interval training | hit, hit session |
| FitPal | old name of ExampleFit | fit pal |

Leave as is: plan, streak
```

`references/glossary-template.md` is an empty copy to start from, and `examples/glossary.md` is the example's glossary as it stood after the clarification round.

- **Term:** the correct spelling.
- **Means:** a few words at most. For an acronym, the full form, which is added on first use. For an old name, "old name of X": the speaker's word stays and `[now X]` is added on first use. It also tells the agent when a word is a name and when it's ordinary language.
- **Heard as:** the ways transcription software gets it wrong. Optional, and the list grows over time.
- **Leave as is:** ordinary words the agent should never change, for example so "my plan" doesn't become a product name.
- **Spelling:** British or American English, applied to the whole transcript.

### Where the glossary lives

The agent looks for it in this order:

1. A path you give in your request ("…using `docs/glossary.md`").
2. A pointer in your project's `AGENTS.md` or `CLAUDE.md`, for example `Transcript glossary: docs/glossary.md`. Keep the table itself in its own file: instruction files load into every session, the glossary only when it's needed.
3. `glossary.md` next to the transcript or in the project folder.
4. If none of these exists, the agent asks.

You can keep one glossary per project, client or team.

### Building it the first time

On the first run, the agent asks for a few documents that use your vocabulary, such as:

- a research plan or discussion guide
- product documentation, a website page or a leaflet
- UI screenshots, for the exact names of menus, buttons and features
- a list of participants, so names are spelled right

It drafts the glossary from these, adds terms it spots in the transcript, and shows you the draft to confirm or edit. You can skip this; the cleanup then fixes formatting and obvious errors only.

### Clarifying what's unclear

After each cleanup, the agent lists what it couldn't resolve. Shortened from the example (`examples/clarifications.md`):

```
1. [12:32] "I actually like jest, the one who does most of my workouts" → Jess (an instructor's name)?
2. [02:26] "It's a bit of a far, it takes a minute" (also [11:13]) → faff (British: a hassle)?
3. [08:24] "the mule ideas I've never really opened" → meal ideas (a feature of the app)?
```

Answer in one message ("1 yes, she's one of our instructors. 2 yes. 3 not sure, leave it marked"). The agent fixes the transcript, leaves item 3 marked `[unclear: meal ideas]` so nobody quotes it as certain, and offers to add Jess to the glossary. Each meeting you clean leaves the glossary a bit more complete, so later cleanups need fewer questions.

## Working with the output

Cleaned transcripts are plain Markdown, so they fit wherever text goes. Some things you can do:

- **Analyse a set of interviews.** Clean a whole round first, then hand the folder to your synthesis tool or method of choice to find recurring themes, quoting the speakers' exact words.
- **Pull quotes into other documents.** Ask your agent for "every quote about pricing, with timestamps" for a research report, deck, PRD or workshop wall. The timestamps let anyone check a quote against the recording.
- **Search across meetings.** With consistent names and terms, a search for a feature or a person finds every mention across all transcripts.
- **Share with people who weren't there.** Send the file as it is; the summary box tells readers whether to read on.
- **Anonymise for wider sharing.** Ask the agent to replace participant names with IDs (`P1`, `P2`, …) in a copy before sharing outside the team.
- **Reuse the glossary.** The same glossary helps with release notes, help articles or any other document that has to get your product names right.

## Limits

- **It doesn't listen to the recording.** Corrections come from context and the glossary, so a mistake that still makes sense can slip through.
- **Written for English transcripts.** Spelling and number rules are English; other languages are untested.
- **Transcripts go to the model your agent uses.** Check participant consent and your organisation's rules before cleaning real conversations.
- **DOCX depends on your agent.** If it can't open Word documents, export the transcript as VTT instead.
- **Long meetings cost more.** Very long transcripts take longer and use more tokens.

## Install

Works with any agent that reads `SKILL.md` folders (Claude Code, Codex, GitHub Copilot and others). The skill lives in the `transcript-cleanup` folder of the [product-tools](https://github.com/adamwaliszewski/product-tools) repository.

1. Download the repository: `git clone --depth 1 https://github.com/adamwaliszewski/product-tools.git`
2. Copy `product-tools/transcript-cleanup` into your agent's skills folder, for example `~/.claude/skills/transcript-cleanup` or the project-level skills folder your agent reads.

There are no dependencies: no scripts, packages or API keys, just instructions your agent follows. Optionally, add a line to your project's `AGENTS.md` or `CLAUDE.md` pointing to your glossary. Then, from the skill folder, try it on the example:

> Clean up the transcript `examples/2026-11-18-maya-chen-interview.vtt` and save the result to `try/`.

Saving to `try/` keeps the shipped "after" file intact. The example glossary already includes the Jess row, so expect at most the faff and meal-ideas questions.

## Folder contents

```
transcript-cleanup/
├── SKILL.md                     Instructions the agent follows
├── README.md                    This file
├── LICENSE                      MIT
├── CHANGELOG.md                 Version history
├── .gitattributes               Keeps line endings as LF
├── docs/
│   └── preview.png              Before/after image from the example
├── references/
│   └── glossary-template.md     Empty glossary to copy into your project
└── examples/
    ├── 2026-11-18-maya-chen-interview.vtt     Before: fictional raw export, errors included
    ├── glossary.md                            The glossary after the clarification round
    ├── clarifications.md                      The agent's questions, the answers, and the report
    └── transcripts/
        └── 2026-11-18-maya-chen-interview_cleaned.md   After: the cleaned transcript
```

## About the example

The example is a fictional user interview about **ExampleFit**, a made-up home-workout subscription app, and its AI coach, Coach Ellie. The participant, the interviewer and everything they say are fictional and were written as demo data. The raw export was made to look like a real Teams transcript: cue IDs, millisecond timings, 2–3 second fragments, a "(Guest)" label, and about 60 typical speech recognition errors (misheard names and terms, numbers as words, fillers and false starts), all added on purpose to show what the skill corrects. Real third-party products (such as Apple Watch, Slack and YouTube) are mentioned only as everyday context.

## Author

Built by **Adam Waliszewski**, pharmacist turned data product leader · [adamwaliszewski.com](https://adamwaliszewski.com). I built it so interview quotes can be trusted and checked, without fixing every transcript by hand.

MIT License, see [LICENSE](LICENSE). Version history in [CHANGELOG.md](CHANGELOG.md).
