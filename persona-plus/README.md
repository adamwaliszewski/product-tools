# Persona+

![Persona+ page for Mia, a fictional home-workout persona: portrait, story, main job and a grid of pains, outcomes, feelings and behaviours, each with an icon showing whether research backs it](docs/preview.png)

We build products for specific people, and every round of research teaches us more about them. Persona+ is an agent skill that gives product teams one place to collect that knowledge and design from it: a story for people, a facts-only version for AI agents.

By **Adam Waliszewski** · [adamwaliszewski.com](https://adamwaliszewski.com)

> **[Open the example persona](https://adamwaliszewski.github.io/product-tools/persona-plus/examples/p1-squeezed-home-exerciser/persona.html)** and click any icon to see the quotes behind a statement.

## Why

**What we learn about users needs a place to build up.** Their needs change, and AI makes them change faster. That calls for frequent contact with users and an easy way to add what you learned each time.

**Agents need to know who they are building for.** We ask them for one screen or piece of software after another, and the user gets lost along the way. The work drifts towards whatever was built last.

**People and agents need different things from a persona.** In my experience, story-based personas work much better for people: a designer, an engineer and a data scientist all understand the same story. An agent doesn't need the story told well. It needs the facts, in few tokens.

## What you get

| | For | What it is |
|---|---|---|
| `persona.html` | People | Two screens: who the person is, and the moments that hurt most, told as short scenes with images |
| `PERSONA.md` | Agents | Every statement with its status, without the quotes: about 1,500 words in the example |
| `RESEARCH.md` | Both, when needed | The studies, quotes and change log behind it |

On the page, an icon shows whether a statement is backed by research or still a guess, and a click opens the quotes. Behind it are three levels: a **guess** has nothing supporting it yet, a **signal** has one or two sources or is contradicted, and **confirmed** means three or more sources and no contradiction. A script sets the level, not the model; a person can overrule it, with a reason.

## How it works

1. **Create.** Give your agent your research and any persona you already have. It drafts the story and the statements and links them to verbatim quotes. You review them before anything is saved, and a script looks up each quote in your text files.
2. **Use.** Agents read the persona before they design, write copy or prioritise. You can also ask them to check a screen or concept against it, to catch drift.
3. **Update.** When new research arrives, the agent proposes changes, including what the page should show first, and you accept or reject each one. It can also check for new research every week, if your agent supports scheduling.

The skill also plans your next research, writes image prompts and exports both screens as PNGs for slides.

## Who it's for

Product managers, designers and researchers who talk to users regularly and build with AI agents.

**Not for:** campaign targeting personas, or teams that don't plan to do research.

## Limits

- It reduces drift but can't prevent it. Agents can still miss instructions, so check the work that matters.
- The status counts sources, and the quote check only proves the words are there. Neither judges whether a quote supports the statement, so read the quotes before a big decision.
- A persona folder holds names and quotes from research. Keep it within the team, and check consent before sharing research with an AI model.
- It writes image prompts; you make the images in your own tool.

## Install

Works with any agent that reads `SKILL.md` folders (Claude Code, Codex, GitHub Copilot and others). Needs Python 3.8+, and Chrome, Chromium or Edge for PNG export.

1. `git clone --depth 1 https://github.com/adamwaliszewski/product-tools.git`
2. Copy `product-tools/persona-plus` into your agent's skills folder, for example `~/.claude/skills/persona-plus`.
3. Ask your agent: "Create a persona from the interviews in `research/2026-q1/`."

[SKILL.md](SKILL.md) has the full workflow and commands; [file-format.md](references/file-format.md) describes the files.

## About the example

Mia is a fictional user of ExampleFit, a made-up home-workout app. She was built in two rounds from 7 of 12 fictional [interviews](examples/interviews) (the other five people fit other segments): 32 statements (12 confirmed, 16 signal, 4 guesses) and 64 quotes. In round two the agent proposed 9 changes; 8 were accepted. The images are AI-generated.

## Author

Built by **Adam Waliszewski**, pharmacist turned data product leader · [adamwaliszewski.com](https://adamwaliszewski.com). I missed a persona like this while designing a therapy-adherence app for parents and children with therapy needs: one I could use to empathise with them, and my agent could work from too.

[MIT License](LICENSE) · [Changelog](CHANGELOG.md)
