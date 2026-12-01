---
name: final-mix
description: Mix stems and effects to a loudness target under a true-peak ceiling, then conform picture and sound into delivery files.
origin: everything-ai-filmmaking
category: post
---

# Final Mix

## Purpose
Balance the score stems and the effect stems into one stereo mix at a
measured loudness, under a true-peak ceiling, and join it to the rendered
frames as a master and a delivery file. Loudness and peak numbers are
measured, not estimated by ear.

## Use When
- `/final-mix`, once score and effect stems exist.
- A temp mix is needed to watch the animatic or a rough cut with sound.

## Inputs
- Stems in `audio/stems/` and `audio/sfx/`.
- The loudness target and ceiling (default −16 LUFS integrated, −1.0 dBTP).
- Rendered frame folders, for the conform.
- `rules/audio/music.md`, `rules/audio/sound-effects.md`.

## Process
1. Write `audio/mix.yaml`: `sample_rate`, `duration_s`, `target_lufs`,
   `ceiling_dbtp`, optional `fade_out_s`, and `tracks` (path, `gain_db`,
   `pan`, `offset_s`).
2. Set relative balance with `gain_db`. Decide per moment whether music or
   effects lead, and write that intent as a comment in the file.
3. Render with `npm run synth -- mix --workspace <ws>`. The mixer measures
   integrated loudness (ITU-R BS.1770 with K-weighting and gating),
   normalizes to the target, and runs a look-ahead limiter on the 4x
   oversampled true peak.
4. Read the report it prints (LUFS and dBTP, also in `audio/mix.wav.json`).
   The target is ±1 LU and the ceiling is a hard limit.
5. Listen against picture. Fix balance in `mix.yaml`, never by editing the
   rendered WAV.
6. Conform: `npm run conform -- --workspace <ws> --frames <dirs> --mix
   <ws>/audio/mix.wav`. It joins the frames, checks for gaps, and writes
   `edit/final/<slug>_master.mov` (ProRes 422 HQ, PCM 24-bit) and
   `<slug>_delivery.mp4` (H.264, BT.709, AAC), checking duration with ffprobe.

## Outputs
- `audio/mix.yaml`, `audio/mix.wav` and its measurement report.
- `edit/final/<slug>_master.mov` and `edit/final/<slug>_delivery.mp4`.

## Quality Bar
- Integrated loudness within ±1 LU of the target; true peak at or below the ceiling.
- The delivery file's duration matches frames divided by fps within one frame.
- Every track in the mix traces to a score or effects spec.

## Common Failure Modes
- Sample peaks under −1 dBFS but inter-sample peaks over −1 dBTP. Only the oversampled meter catches it.
- Pushing loudness by gain until the limiter pumps.
- Conforming with a gap between shot folders, so the picture slips against sound.

## Related Agents
- sound-designer
- composer
- editor

## Related Commands
- /final-mix
- /score
- /edit-plan

## Notes
The true-peak meter uses a longer interpolation filter than the BS.1770
reference so transients read the way ffmpeg's `ebur128=peak=true` meter reads
them. Check a delivery with ffmpeg if a platform measures it that way.
