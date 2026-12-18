# Synthesis rules

How to turn sources into claims and evidence (`create`), and how to map new research onto an existing persona (`update`).

## Reading sources

- Read every source in full. Don't skim or sample; the point is that nothing is invented.
- Participant answers are the evidence. Interviewer questions are context only.
- Prefer what people **did** over what they think they'd do. The second can support a claim, but say so in the evidence `note`. If a claim rests only on what people think they would do, tell the human and suggest an `override` to `signal`.
- Keep a running list of candidate claims per part (job & goals, pains, moments, behaviours, context) with the quotes that back each.

## Evidence

- **Verbatim.** Copy the quote exactly, as one contiguous excerpt. Cut at sentence boundaries; never stitch two passages together or fix grammar. Two passages = two evidence items.
- **Short.** One to three sentences that carry the point.
- **Traceable.** Each quote names its study (`S1`), source, date and `where` in the original (timestamp `04:15`, page, question, row). Check it. Every study says where its originals are kept; don't copy them into the persona folder.
- **One source name.** Write `source` the same way every time (`I03 Sofia Marquez`, `Support tickets Oct 2026`). The status rule counts distinct sources by it.
- **Numbers count.** For analytics and closed survey questions, the quote is the finding with the number and sample size. One export or one survey is one source.
- **Team knowledge is not evidence.** It is a guess's `basis`.
- **Translations.** A quote translated from another language is marked in the `note` (who translated it).

## Concept first

The persona's shape comes from its concept, not from whatever the latest study happened to ask about.

1. **Start from the concept.** If a proto-persona, earlier persona or team concept exists, turn each of its points into a claim in its own meaning: goals into `OUT`/`FEEL`, pains into `PAIN`, bio and role into `CTX`, the main responsibility into `JOB`. Keep them as guesses with a `basis` that names the source.
2. **Then attach evidence.** For each claim, look for quotes that genuinely say the same thing about the user and link them. Don't reword a concept claim to fit a quote you have.
3. **Keep the study's topic in the quotes.** A study about one feature (an optimiser, a screen, a metric) produces quotes in that feature's words. The claim states what it means for the user's job in general; the quote keeps the specifics.
4. **Add from research sparingly.** A finding the concept doesn't cover becomes a new claim only if it is about the persona's job in general and fits the segment. List these separately for the human, so they can see what came from the concept and what from research.
5. **Visible gaps are fine.** A persona with many guesses is honest about what hasn't been researched yet; it also writes the research backlog.

## From signals to claims

1. Cluster candidate statements that say the same thing about the user. One claim per cluster.
2. Write the claim for the segment, in one sentence ([persona-model.md](persona-model.md)).
3. Link every quote that supports it, from every source that mentions it (`for`). More sources, stronger status; don't stop at the first quote.
4. Look actively for **contradicting** evidence: people for whom the claim isn't true (`against`). A persona without contradictions usually means nobody looked.
5. If something matters for the decision but no source covers it, keep it as a guess with a `basis`, or leave it out. Never back a claim with a quote that only loosely fits.
6. **People outside the segment.** Don't link their quotes. List the file under Plan › Read, name the person in the study `note` and tell the human. If someone only partly fits, ask.
7. Don't average segments. If a group behaves very differently, say so and suggest a separate persona.

## Mapping new research (update)

For every relevant signal in the new batch:

| The new signal… | Change |
|---|---|
| says the same as an existing claim | `support` |
| says the opposite, or shows it isn't true for some users | `contradict` |
| shows the claim is right but imprecise | `modify`, only if the meaning stays the same |
| shows the claim means something different | `retire` the old one and `add` a new one, so old citations stay true |
| is a new outcome, feeling, pain, behaviour, context or moment | `add` |
| backs a guess | `support` the guess; it becomes `signal` |
| speaks against a guess | `contradict` it; it stays a `guess`. If nobody supports it, suggest retiring it |
| makes a claim irrelevant (e.g. the product changed) | `retire`, with the reason |

Then:
- Check whether a pain moment changed or a new one is now among the biggest. Propose it, and expect new image prompts.
- Check whether a claim off the page now matters more than one on it. Propose a `move`, with what it replaces and why.
- Check that the story and signature quote are still true. Fix them by editing PERSONA.md › Story and running `build` after the proposal is applied.
- One rationale per change: what the new evidence shows, in one or two sentences.
- List every research file you read in the proposal's `files`, including ones that led to no change, so `scan` won't offer them again.
- Signals that don't touch the persona's job aren't changes. Mention them to the user instead.

## Status rule

You don't set statuses; the script does ([file-format.md](file-format.md#status-and-the-icon)). Use `proposal` to see what a change would do. Suggest an `override` only when the rule is clearly wrong for a claim (e.g. three sources from the same household), and say why. The human decides.
