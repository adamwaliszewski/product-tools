---
schema: persona-plus/3
id: P1
name: Mia
title: The squeezed home exerciser
product: ExampleFit, a home-workout app (fictional)
segment: Working adults who fit short workouts at home around jobs, children, shifts or travel, in small or shared spaces.
decision: How to plan and schedule workouts (plan logic, variety, restarts after missed days) for users with little time and space at home.
access: Fictional example: ExampleFit and all participants are made up. A real persona folder holds research data (names, verbatim quotes), so share it only within the team.
created: 2026-11-21
updated: 2026-11-26
hash: 9ae122b2bd3523d4
---

# P1 · Mia: The squeezed home exerciser

> The persona, for agents using it in design, copy or priorities. AGENTS.md says what lives where.
> Status: guess = nothing supports it yet · signal = 1–2 sources, or contradicted · confirmed = 3+ sources, not contradicted. The date is that of the latest evidence.
> Cite claim IDs. Treat guesses as assumptions. Quotes behind each EV- ID are in RESEARCH.md; you rarely need them. Change claims only through a proposal (persona.py proposal / apply).
> 32 claims (12 confirmed, 16 signal, 4 guess) · updated 2026-11-26

## Story

Mia works full time and fits a short workout into the one gap her day leaves (5 a.m., lunchtime, after the children's bedtime), in a small space shared with people who are asleep or working nearby. She wants the plan to decide for her, but jumping moves cause noise trouble and the quiet versions feel like half a workout. When shifts, travel or illness swallow a week, the app wipes her streak and turns the week red, and starting again from zero feels worse than not starting. She wants proof that she is getting stronger, but the app only shows her streak and a weight line that hasn't moved.

- quote: EV-0055 · "It just needs to cope with people whose weeks aren't all the same."
- built from: P1-CTX-01, P1-CTX-02, P1-CTX-03, P1-JOB-01, P1-BEH-02, P1-PAIN-01, P1-PAIN-02, P1-CTX-04, P1-PAIN-03, P1-OUT-02, P1-PAIN-04

## Job & goals

### Main job

- **P1-JOB-01** · confirmed · 2026-11-18 · Get a workout that actually does something into whatever gap the day leaves, without having to plan or choose it.
  - for: EV-0002, EV-0005, EV-0024, EV-0054

### Desired outcomes

- **P1-OUT-01** · signal · 2026-11-11 · A full-effort session that really takes 15 to 20 minutes, so it fits the slot they have.
  - for: EV-0021, EV-0025
- **P1-OUT-02** · confirmed · 2026-11-24 · Proof that they are getting stronger (reps, hold times, everyday tasks), not just a weight number.
  - for: EV-0011, EV-0040, EV-0060
- **P1-OUT-03** · guess · — · Being able to tell the plan how much time they have today and get a workout that fits it.
  - basis: Support team's experience (no ticket export yet)

### How they want to feel

- **P1-FEEL-01** · signal · 2026-11-18 · Wants to feel in control of their body again and keep a health worry (a bad back, blood pressure, post-birth weakness) from coming back.
  - for: EV-0008, EV-0035
- **P1-FEEL-02** · confirmed · 2026-11-12 · Wants exercising to feel shared with someone close (a partner, sibling or friend, even in another home), not like something done alone.
  - for: EV-0022, EV-0044, EV-0064
- **P1-FEEL-03** · confirmed · 2026-11-12 · Wants a missed week or a short session met with understanding ('rough week, see you when you're ready', 'five minutes counts'), not a telling-off.
  - for: EV-0023, EV-0033, EV-0041, EV-0051

## Pains

- **P1-PAIN-01** · confirmed · 2026-11-12 · Jumping moves cause noise trouble with children, flatmates or neighbours below.
  - for: EV-0015, EV-0028, EV-0046
- **P1-PAIN-02** · signal · 2026-11-11 · Quiet versions leave gaps where they stand still, so the session feels like half a workout.
  - for: EV-0017, EV-0027
- **P1-PAIN-03** · confirmed · 2026-11-12 · A missed day or week wipes the streak or turns the week red, which feels like being told off, and starting again from zero feels worse than not starting.
  - for: EV-0020, EV-0019, EV-0030, EV-0049, EV-0059
- **P1-PAIN-04** · confirmed · 2026-11-18 · The app shows only weight and streak, so a flat weight line makes months of effort look like nothing happened.
  - for: EV-0006, EV-0007, EV-0029, EV-0040
- **P1-PAIN-05** · signal · 2026-11-24 · Disengages when the same workout keeps coming back, especially when it is presented as new or as progress; an occasional familiar workout is welcome.
  - for: EV-0004, EV-0010, EV-0062
  - against: EV-0048
- **P1-PAIN-06** · confirmed · 2026-11-12 · The plan ignores what they told the quiz (level, body, where they train), so they stop trusting it.
  - for: EV-0018, EV-0036, EV-0053
- **P1-PAIN-07** · signal · 2026-11-10 · Pausing and finding their place again after an interruption is fiddly, so half-done workouts are lost or restarted.
  - for: EV-0039
- **P1-PAIN-08** · guess · — · Afraid that retaking the quiz to change the plan would wipe their history and streak, so they live with a plan that doesn't fit.
  - basis: Support team's experience (no ticket export yet)
- **P1-PAIN-09** · signal · 2026-11-24 · Feels cheated when a 'level up' turns out to be the same workout with longer timings.
  - for: EV-0056, EV-0057

## Pain moments

- **P1-MOM-01** · signal · 2026-11-12 · Jumping during the only free slot wakes the household, and the workout ends in guilt.
  - title: The monster in the ceiling
  - scene: Quarter past nine, the children finally asleep in the room above. Mia pushes the armchair back, props the phone on the bookshelf and starts the jumping jacks. Two minutes in, a small child appears on the stairs in tears, sure there is a monster in the ceiling. Mia sits on the bottom stair with the instructor frozen mid-jump, thinking there is no time in this house when she can do this.
  - pains: P1-PAIN-01, P1-PAIN-02
  - for: EV-0015, EV-0016, EV-0046
- **P1-MOM-02** · signal · 2026-11-12 · Opening the app after a week swallowed by shifts or travel and seeing it marked as failed.
  - title: The red week
  - scene: Saturday, after a week of night shifts and no sleep worth the name. Mia opens the app on the edge of her bed to restart, and the week glares back at her: zero out of three, in red, the streak gone. She came to do a workout; instead she closes the app and doesn't open it again for days.
  - pains: P1-PAIN-03
  - for: EV-0030, EV-0049
- **P1-MOM-03** · signal · 2026-11-18 · Taking stock after months of workouts and finding the app can only show a flat weight line.
  - title: The flat line
  - scene: A quiet Sunday, months into the plan. Mia opens the app to take stock and finds only a streak and a weight graph that hasn't moved. She does her own push-up test on the living-room floor, beats her first-week score three times over, and types the number into her phone's notes because the app has nowhere to keep it.
  - pains: P1-PAIN-04
  - for: EV-0007, EV-0029

## Behaviours

- **P1-BEH-01** · signal · 2026-11-12 · Adapts each workout to the room, the noise limit and their body as they go, slowing, swapping or skipping moves.
  - for: EV-0026, EV-0047
- **P1-BEH-02** · signal · 2026-11-18 · Means a plan that decides for them; picking from the library feels like leaving the plan.
  - term: the plan
  - for: EV-0005
- **P1-BEH-03** · signal · 2026-11-12 · Reads the weekly goal as pass or fail: anything below target means they 'failed' the week.
  - term: failed
  - for: EV-0032, EV-0050
- **P1-BEH-04** · signal · 2026-11-24 · Plans the coming week's workouts at the weekend around known commitments.
  - for: EV-0063
  - basis: Team workshop, 2026-11-20
- **P1-BEH-05** · guess · — · Puts off switching to a quiet or easier plan because it feels like a downgrade.
  - basis: Team workshop, 2026-11-20
- **P1-BEH-06** · signal · 2026-11-24 · Relies on a reminder at their usual gap as a nudge on busy days.
  - for: EV-0009, EV-0052
  - against: EV-0061
- **P1-BEH-07** · signal · 2026-11-24 · Means new moves and a new challenge, not the same routine for longer.
  - term: the next level
  - for: EV-0058

## Context

- **P1-CTX-01** · confirmed · 2026-11-18 · Works full time and exercises in the one gap the day leaves, at its edges: 5 a.m., lunchtime, after the children's bedtime, around shifts or hotel nights.
  - for: EV-0001, EV-0012, EV-0024, EV-0037, EV-0042
- **P1-CTX-02** · confirmed · 2026-11-18 · Exercises in a small space that has another use: the living room with the furniture pushed back, the strip of floor beside a bed, a hotel room.
  - for: EV-0003, EV-0026, EV-0045
- **P1-CTX-03** · signal · 2026-11-10 · Shares the home with people who are asleep, working or on a call nearby during the only free slot (children, partner, flatmates, neighbours below).
  - for: EV-0014, EV-0038
- **P1-CTX-04** · confirmed · 2026-11-12 · Loses whole weeks when shifts, travel or illness take over, then tries to come back.
  - for: EV-0019, EV-0031, EV-0055
- **P1-CTX-05** · confirmed · 2026-11-12 · Started after a wake-up call about their body or health (back pain, a doctor's warning, clearance after giving birth, an unflattering photo).
  - for: EV-0013, EV-0034, EV-0043
- **P1-CTX-06** · guess · — · New Year and back-to-school periods prompt a fresh start.
  - basis: Team workshop, 2026-11-20
