---
description: Synthesize the effects, mix them with the score at the loudness target, and conform picture and sound.
---

# /final-mix

## Purpose

Finish the soundtrack and the film: synthesize every effect against the
final animation, mix effects and score to a measured loudness under a
true-peak ceiling, and conform the rendered frames with the mix into a
master and a delivery file.

## Use When

- Score stems exist and the final animation is approved (contacts are final).
- After re-renders, to re-conform.
- Early, as a temp mix over the animatic.

## Inputs

- `workspace` (path, required).
- `frames` (paths, required for the conform): shot folders in order, or one parent folder.
- `target_lufs` (number, optional, default −16) and `ceiling_dbtp` (number, optional, default −1.0).

## Invokes Agents

- sound-designer
- composer
- editor

## Required Skills

- sound-synthesis
- final-mix

## Process

1. Spot the picture: list beds, events and contacts with frames.
2. Write `audio/sfx.yaml` and render: `npm run synth -- sfx --workspace <ws>`.
3. Write `audio/mix.yaml` (tracks, gains, target, ceiling) and render:
   `npm run synth -- mix --workspace <ws>`. Read the LUFS and dBTP it prints.
4. Listen against picture; adjust gains or cue times in the YAML and re-render.
5. Conform: `npm run conform -- --workspace <ws> --frames <dirs> --mix <ws>/audio/mix.wav`.
6. The editor watches the delivery file start to end; log any sync shift
   in the edit notes.

## Outputs

- `audio/sfx.yaml`, `audio/sfx/*.wav`.
- `audio/mix.yaml`, `audio/mix.wav`, `audio/mix.wav.json`.
- `edit/final/<slug>_master.mov`, `edit/final/<slug>_delivery.mp4`.

## Notes

- Every effect is synthesized; no recorded or library effects.
- Conform needs ffmpeg and ffprobe on the PATH (or `--ffmpeg <path>`).
- Related: `/score` (before), `/frame-review` (should be done before the final conform).
