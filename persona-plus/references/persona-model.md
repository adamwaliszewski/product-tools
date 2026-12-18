# Persona model

Five parts, problem first. It blends jobs to be done (what the user is trying to get done and how they judge success) with goal-directed design (how they want to feel, what they do today, and the scenarios where it goes wrong). IDs and fields are in [file-format.md](file-format.md).

| Part | Codes | The question it answers |
|---|---|---|
| Job & goals | `JOB`, `OUT`, `FEEL` | What are they trying to get done, how do they judge success, how do they want to feel? |
| Pains | `PAIN` | What gets in the way? |
| Pain moments | `MOM` | When does it hurt most? |
| Behaviours | `BEH` | What do they do today, and in which words? |
| Context | `CTX` | Who are they, where, with what constraints? |

Plus a **story** (3–5 sentences, restating claims only) and a **signature quote**. The story is what people see first on the persona page, so write it to be read: who they are, what they're trying to do, what gets in the way. That's the whole model. Aim for 20–35 claims; more usually means claims that should be merged.

## Concept first

A persona describes a kind of user and their job in general, not the findings of the last study. When a proto-persona or team concept exists, every point in it becomes a claim (a guess until evidence fits). Research then confirms, contradicts or adds. Words that belong to one study's topic (a feature, a metric, a screen) stay in the quotes; the claim says what it means for the user's job. Within each part, write the defining claims first: the page shows the first few.

## Writing a good claim

- **One idea, one sentence.** Split "Works from home and has no space" into two claims.
- **Specific and observable.** "Works out at lunchtime between calls, 20 minutes at most" beats "Is busy".
- **About the user, not the product.** "Doesn't want to choose workouts herself" is a claim. "Needs a shuffle button" is a solution: it belongs in `use` output, not in the persona.
- **No hedging.** Uncertainty shows in the status, not in "maybe" or "some users".
- **For the segment, not one person.** A detail only one participant mentioned can still be a claim (it will show one source), but phrase it for the segment. Use "they", not the persona's pronoun; only the story and scenes are about her or him.

## Job & goals

**Main job (`JOB`, exactly one).** The progress the user is trying to make, in their situation, without naming a product: verb + object + context. "Get a workout that actually does something into whatever gap the day leaves, without having to plan it."

**Desired outcomes (`OUT`).** How they judge success. Measurable where possible: "A full-effort session that really takes 15–20 minutes", "Can see they're getting stronger, not just a weight number".

**How they want to feel (`FEEL`).** The emotional and social side: "Feel in control of their body again", "Not feel like they've failed at one more thing". This is where goal-directed design's experience goals live.

## Pains (`PAIN`)

What blocks, slows down, frustrates or puts the job at risk, in the user's experience: "A missed week wipes the streak, which feels like being told off". Include worries that stop them using a solution ("Afraid the wrong move will hurt her back"). Not a missing feature.

## Pain moments (`MOM`)

2–4 concrete scenes where the problem hurts most: the scenarios. Each has a short `title`, a `scene` (2–4 sentences: setting, what happens, what they feel) and the `pains` it shows. The statement says why the moment matters ("This is when people give up for the week"). Pick moments that are frequent or decisive, vivid enough to draw, and that show different pains. Write the scene as a short story: it is the main text on the moments screen, with its quotes one click away (In their words). They anchor the images and the moments screen of persona.html, which shows the first two in PERSONA.md order.

## Behaviours (`BEH`)

What they do today to get the job done, including workarounds and the words they use. "Pushes the coffee table against the sofa to make room", "Does a walk instead when the plan workout repeats". Use `term` for vocabulary: `term: my plan`, statement: "Means the workout the app picks for today; anything else feels like going off-plan." These feed `voice` mode.

## Context (`CTX`)

Who they are and where the job happens: role and life situation, environment, devices, when and how often, who's around, constraints (time, money, space, skills). What got them started can go here too ("Started after weeks of back pain at the kitchen table"). Demographics only if they change the job.

## Out of scope by design

- Separate sections for job steps, gains, triggers, objections and mental models: they fold into the five parts above.
- An anti-persona, and a "relationship with AI" module.
- Confidence scores: the status rule and the evidence speak for themselves.
