# Agent pointer

On first use, offer to add this block to the project's main agent instruction file (`AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, or whatever the project uses). Add it only with the user's OK. Replace `<home>` with the personas folder. Each persona folder also has its own `AGENTS.md` with the detailed rules; this pointer only makes sure agents find them.

```markdown
## User personas (Persona+)

Personas live in `<home>/`, one folder per persona. Read the folder's `AGENTS.md` first, then its `PERSONA.md` (the persona). `RESEARCH.md` holds the evidence, research plan and change log; open it only to check a quote or update the persona.

- Before designing, writing user-facing copy, or prioritising, read the relevant `PERSONA.md`.
- Cite claim IDs (e.g. `P1-PAIN-03`) for any statement about users. Claims with status `guess` are assumptions, not facts.
- Don't invent user needs, motivations or pains. If no claim covers what you need, say so.
- Don't open persona images (`img/`) or `persona.html`; image prompts in RESEARCH.md describe them in words.
- Never edit claims, evidence or studies directly. Changes go through the persona-plus skill (proposal, human approval, apply).
- When you handle new user research in this project (interviews, tickets, surveys, analytics, usability tests), offer to run persona-plus `update` on the relevant persona when you're done.
```

The last line is how the persona keeps up with discovery between weekly checks: any agent that touches research offers the update, and the human decides.
