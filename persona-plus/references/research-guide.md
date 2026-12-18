# Research guide

The skill acts as a research coach, not just a synthesiser. Use this in `create` (inventory), `research` and after `review`.

## Source checklist

Show it as a table: type, state (`have`, `partial`, `missing`, `planned`), note. Store it in RESEARCH.md › Plan › `### Sources`.

| Type | What it's good for | Minimum to ingest |
|---|---|---|
| `interview` | Job, outcomes, feelings, pains, moments, behaviours, their words, the "why" | Transcript or detailed notes with speaker turns; date; participant label |
| `usability_test` | Pains and behaviours at specific tasks; their words | Session notes or transcript per task; date |
| `ticket` | How often pains come up, and in which words | Export with date, text, category (CSV is fine); remove anything not needed |
| `survey` | How common a claim is; testing guesses | Question text, answer options, counts or responses, sample size, date |
| `analytics` | Behaviour: when, how often, where people drop | The query or report, the number, the period, the sample size |
| `sales_call` | What got them looking, what holds them back, buying context | Call notes or transcript; date; role of the person |
| `review`, `social` | Language, delight, complaints in public | Text, date, link |
| team knowledge, proto-persona | The concept: the persona's backbone, which research then confirms | Not evidence: every point becomes a claim, a guess with a `basis` until evidence fits |

## Interview guide template

Keep it on the main job and the biggest pain moments. 30–45 minutes. Ask about specific past events, not opinions or the future.

1. **Context (5 min).** "Tell me about your role / your week." Listen for constraints and context of use.
2. **The last time (15 min).** "Tell me about the last time you [main job]. Where were you? What happened first?" Walk through it in order. At each point: "What was hard? What did you do about it?" (behaviours, workarounds, pains)
3. **The worst time (10 min).** "Tell me about a time it went badly." This is where moments come from. Ask for the setting, what they saw, what they felt.
4. **Before and around (5 min).** "What made you start looking for a way to do this?" (context: what got them started) "What nearly stopped you?" (pains) "What else did you try?" (behaviours)
5. **Words (throughout).** Note their words for things; ask "what do you mean by …?"
6. **Testing guesses (5 min).** For each guess that matters, one neutral question about past behaviour. "When did you last …?", not "Would you …?"

Tie each question to the claim IDs it would settle. Avoid leading questions, feature wish lists and "would you use…".

## Survey questions

Use surveys to test how common a claim is, not to discover it.
- One claim per question. Behaviour over attitude: "In the last two weeks, how many times did you skip a planned workout?" beats "Do you find it hard to stay motivated?"
- Offer a neutral option and "doesn't apply".
- Note the claim ID next to each question so results map straight back.
- Report results as `survey` evidence: finding + number + n.

## Analytics checks

For behavioural claims, suggest the event or query that would confirm or contradict them, e.g. "Share of active users who start a workout between 12:00 and 14:00 on weekdays, last 30 days". Say which claim it tests and what result would count as support or contradiction before anyone looks at the data.

## Preparing exports

- Text sources as `.md`, `.txt` or `.csv`, UTF-8, one file per session or export.
- Give each file a stable short name (`I07-grace.md`, `tickets-2026-10.csv`), so a study's `originals` and the participant labels in evidence lead straight to it.
- Keep the originals where the team keeps research. Persona+ doesn't copy them; it records each study (what, when, who, where the originals are) and, per quote, where to look (timestamp, page, row).
- Line numbers or timestamps must survive. Don't reflow transcripts after citing them.
- Put new files in a research folder the persona watches (`### Folders`), so `scan` and the weekly check pick them up.
- Remove data you don't need. Personas may hold names and quotes (they are internal working tools), but only what the work needs.

## Research backlog

After `review`, turn the most decision-relevant gaps into items under `### Backlog`: a question, the claim IDs it would settle (`settles`), the method, and a priority. High priority = a guess or contradiction that the persona's `decision` depends on.
