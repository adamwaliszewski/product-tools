# Persona {{ID}} · {{NAME}}: how this folder works

One persona, kept with the Persona+ skill. Every statement about the user is a claim with an ID, a status and the evidence behind it.

## What lives where

| File | Read it when | What's in it |
|---|---|---|
| `PERSONA.md` | **You use the persona**: design, copy, prioritising, evaluating ideas | The story and every claim, with its status (guess, signal, confirmed), the date of its latest evidence and the IDs of its evidence. Lean on purpose. |
| `RESEARCH.md` | You check a quote, update the persona, plan research or make images | **Studies** (what research was done, when, with whom, where the originals are kept), **Evidence** (the verbatim quotes, each with study, participant, date and timestamp), **Plan** (source checklist, research backlog, watched folders, files already read), **Images** (prompts that describe each picture in words) and the **Change log** (every accepted change, newest first). |
| `persona.html` | Never, as an agent | Two screens for people (the story-led persona, its two worst moments), with an evidence panel behind every statement; generated from both files. |
| `img/` | Never, as an agent | Portrait, scene and point-of-view images for people. |

Full research files (recordings, transcripts, exports) stay where the team keeps them. They are not copied here; each study in RESEARCH.md says where they are, and each quote says where in them to look.

## Where new things go

| New thing | Goes in | How |
|---|---|---|
| A claim, or a change to one (status, wording, retiring) | PERSONA.md | Proposal → human accepts → `persona.py apply` |
| A quote or finding | RESEARCH.md › Evidence | In the same proposal, linked from the claim it supports or contradicts |
| A new piece of research | RESEARCH.md › Studies | In the proposal (`studies`): type, name, when, who, where the originals are |
| A research question or a source to collect | RESEARCH.md › Plan | Edit, then `persona.py build` |
| An image prompt or a finished image | RESEARCH.md › Images, file in `img/` | Edit, then `persona.py build` |
| The story or signature quote | PERSONA.md › Story | Edit, then `persona.py build` |
| A record of what changed | RESEARCH.md › Change log | Written by the script; never by hand |

## Rules for agents

- **Read PERSONA.md to use the persona.** Open RESEARCH.md only to check a quote, update the persona or plan research. Don't read `persona.html` for facts.
- **Don't open image files.** What each image shows is in its prompt in RESEARCH.md › Images. If someone shares a path in `img/`, read that entry instead. Open an image only when the user explicitly asks you to look at the picture.
- **Cite claim IDs** (e.g. `{{ID}}-PAIN-03`). Status `guess` means nothing supports it yet: treat it as an assumption and say so.
- **Don't invent** needs, motivations or pains. If no claim covers what you need, say so and call it a new guess.
- **Don't change claims, evidence or studies by hand.** The script checks a hash and refuses hand edits. Use the persona-plus skill.
- When you handle new research for this persona, offer to run persona-plus `update` when you're done.
