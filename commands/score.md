---
description: Compose the original score as data in audio/score.yaml and render it to stems with the synth provider.
---

# /score

## Purpose

Write the film's original music as note data timed to the locked picture and
render it to one stem per instrument. The music brief sets the strategy; the
layout's sync points set the hits.

## Use When

- The music brief exists and `3d/layout.yaml` is locked (or the edit plan's timing is final).
- Cuts moved and the hits must follow.

## Inputs

- `workspace` (path, required).
- `samples` (path, optional): root of the instrument sample library; default `SYNTH_SAMPLE_ROOT`.
- `cue` (string, optional): compose or revise one cue only.

## Invokes Agents

- composer
- sound-designer

## Required Skills

- music-composition
- music-direction

## Process

1. Read `story/music-brief.yaml` and the layout; list hit times in seconds.
2. Confirm the sample library's license and record it in
   `references/manifest.yaml` (`role: instrument_samples`) and in the score's
   `license_notes`.
3. Write `audio/score.yaml` from `templates/score/score.yaml`: instruments
   (sample folder and file-name pattern, or a synth voice), then events.
4. Render: `npm run synth -- score --workspace <ws> [--samples <root>]`
   (`--dry-run` first to check the spec).
5. Listen against the animatic or the cut; revise and re-render.
6. The sound-designer checks the score against the brief and takes the stems into the mix.

## Outputs

- `audio/score.yaml` (`schemas/score.schema.json`).
- `audio/stems/<instrument>.wav` and a generation record under `generations/audio/`.

## Notes

- No API, no key: the synth provider runs in Blender's bundled Python.
- Samples are instruments only; no pre-made loops or music.
- Related: `/music-brief` (before), `/final-mix` (after).
