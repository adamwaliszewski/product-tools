# Image prompting

The images make people feel the problem; they aren't decoration. The user makes them in the image tool of their choice. The skill writes the prompts and keeps the slots.

## Agents don't look at the images

Images exist for people. Everything an agent needs to know about an image is in words in RESEARCH.md › Images:

- Each image's **prompt describes what it shows**. Write it so someone who never sees the picture understands it.
- Images are **files in `img/`**, never `data:` URIs or URLs (`check` enforces this). persona.html only links to them, so reading the persona's files never pulls image data into an agent's context.
- When someone shares or mentions an image path (`img/img-scene-02.png`), read that image's entry under `## Images` in RESEARCH.md instead of opening the file. Open an image only when the user explicitly asks you to look at it, e.g. to check it matches the prompt.

## The pack

| ID | Kind | What it shows |
|---|---|---|
| `IMG-PORTRAIT` | portrait | A tight, humane head-and-shoulders portrait on a plain background (no situation) |
| `IMG-SCENE-NN` | scene | Pain moment NN from the outside: setting, action, emotion |
| `IMG-POV-NN` | pov | The same moment through their eyes: what they look at, hold, hear |

`NN` is the moment's number (`P1-MOM-02` → `IMG-SCENE-02`, `IMG-POV-02`). Save each as `img/<id in lower case>.png`, e.g. `img/img-scene-02.png`.

## Character sheet

Written once, repeated at the top of every prompt so the person looks the same in every image:
- age range, build, skin tone, hair, face, one or two recognisable details that never change (glasses, a watch)
- a **wardrobe**, not an outfit: the range of clothes they wear. Each prompt then says what they wear in that image (`Wearing: …`, or `Visible clothing: …` in a POV), to fit the day and the situation. Never put one fixed outfit in the sheet: it repeats in every image and makes the person look like they never change clothes
- their usual environment, consistent with the Context and Behaviours claims
- one visual style for the whole pack. Default: **photorealistic, like a candid smartphone photo** (natural available light, true-to-life skin and colours, slight depth of field, no retouching or studio look), so the persona feels like a real person. Use another style only if the user asks

Keep diversity attributes consistent with the research segment; don't make them up for effect or default to a stereotype.

## Guardrails

Appended to every prompt. Start from this and adapt:

> No text, logos, brand names or app interfaces with readable words. Realistic, respectful depiction; no caricature or stereotypes. Ordinary, lived-in surroundings, not staged or glamorous. Keep [name]'s face, hair and build exactly as in the character sheet; clothes follow each prompt. This is a synthetic photo-realistic image of a composite persona, not a real person; persona.html labels every image "AI-generated"; keep that label when you share it.

## Prompt templates

Each prompt holds only the part that changes. `persona.py prompts <folder> [ID]` prints the full prompt to paste (character sheet + prompt + guardrails).

**Portrait**
> Tight head-and-shoulders portrait of [name], face and shoulders filling most of the frame, looking slightly off camera with [expression]. Wearing: [outfit]. Plain, softly blurred neutral background with no recognisable setting. Soft window light. Vertical 4:5, eyes in the upper third, a little space above the head.

**Scene**
> [Setting from the moment's scene]. [Name] [action at the moment the pain peaks]. Expression: [specific emotion: "tired, half-distracted", not just "sad"]. Wearing: [outfit for that day and situation]. Details that tell the story: [2–3 objects from the claims]. Framing: [medium / wide], [lighting]. Landscape 3:2. The whole scene in frame with room around the people; nothing important near the edges, above all the top and bottom.

**POV**
> First-person view through [name]'s eyes: [what they look at in that moment]. Hands visible [doing what]. Visible clothing: [sleeve, cuff or knees, matching the scene]. Shallow depth of field, [lighting]. No readable text on screens; shapes and colours only. Landscape 3:2.

## Composition fits the page

persona.html shows the portrait as a large 4:5 photo beside the name, so it must be a tight head-and-shoulders shot on a plain background, not a situation; scenes are made at 3:2 and shown cropped to 2:1, so the top and bottom eighth are cut off until the image is enlarged. That's why the portrait prompt asks for the head in the upper half and the scene prompts for 3:2 with nothing important at the edges. Keep these endings when you write or rewrite prompts.

## Keeping it in sync

- When a moment is modified or retired, `apply` marks its images `outdated` and says so. Rewrite the prompts and tell the user which images to remake.
- New moment → add its scene and POV prompts.
- Changing the character sheet changes every image. Only do it when the research says the persona looks or lives differently, and tell the user all images need remaking.

## Filling a slot

When the user has made an image: save it as `img/<id>.png` (ask them to, or move the file they give you, without opening it), and run `persona.py build`: it finds the file and sets the image path on its line in RESEARCH.md. Remove `outdated: yes` if it replaces an outdated image. Users can copy prompts straight from the empty image slots in persona.html.
