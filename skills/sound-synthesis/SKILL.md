---
name: sound-synthesis
description: Synthesize every sound effect from parameterized recipes timed to the layout's sync points.
origin: everything-ai-filmmaking
category: post
---

# Sound Synthesis

## Purpose
Make every effect in the film from code: rain, thunder, wind, flame flutter,
small footsteps, an ignition, birds and pond water, cloth flaps, a breath, and
creature calls such as a quack. Effects are cues in `audio/sfx.yaml`, each a
recipe with parameters and a start time, rendered to stems by the `synth`
provider. Timing comes from the locked layout, so effects land on the frames
the picture shows.

## Use When
- `/final-mix`, before the mix.
- A picture change moves a contact (a step, a touch) by a few frames.

## Inputs
- `3d/layout.yaml` sync points; the final animation's contact frames.
- The sound-designer's spotting notes and the music brief.
- Recipes in `providers/audio/synth/sfx.py`: `rain`, `thunder`, `gust`,
  `flame_flutter`, `wax_step`, `ignition`, `quack` (a voiced call: `f0`,
  `glide`, `droop`, `mew`, `rasp`), `birdsong`, `water_lap`, `dirt_step`
  (`weight`), `cloth_flap` (`size`), `inhale`.

## Process
1. List every sound the picture implies, on screen and off: beds (rain,
   room), events (thunder, a gust), and contacts (steps, touches).
2. Convert each event frame to seconds with the same formula as the score.
   Take contact frames from the final animation, not the animatic.
3. Write cues: `stem` (the output file), `recipe`, `start_s`, `gain_db`,
   `pan`, optional `fade_in_s` and `fade_out_s`, and `params` (duration,
   intensity, seed and recipe-specific values such as `distance` or
   `whistle_hz`).
4. Vary seeds across repeated sounds so no two steps are identical.
5. Shape level over time with recipe envelopes (for example a `level` list on
   `flame_flutter`) instead of stacking cues.
6. Render with `npm run synth -- sfx --workspace <ws>`; one stem per `stem`
   name lands in `audio/sfx/`.
7. Listen against picture and nudge start times. Record any shift from the
   locked sync point and why.

## Outputs
- `audio/sfx.yaml`.
- Effect stems in `audio/sfx/`, with a generation record.

## Quality Bar
- Every contact on screen has a sound within one frame of it, or a written reason for silence.
- No recorded or library sound effect is used.
- Repeated sounds use different seeds.

## Common Failure Modes
- Steps timed to the animatic after the walk was re-animated.
- One loud bed that masks the contact sounds.
- Copy-pasted cues with the same seed that sound like a loop.

## Related Agents
- sound-designer
- composer
- editor

## Related Commands
- /final-mix
- /score

## Notes
Add a recipe to `sfx.py` (with a test in `tests/bpy/`) when a film needs a
sound no recipe can approximate; keep its parameters generic.
