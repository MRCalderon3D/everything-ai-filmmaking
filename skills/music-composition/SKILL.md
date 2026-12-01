---
name: music-composition
description: Compose an original score as note data (tempo, instruments, events, sync points) that renders through a sampler.
origin: everything-ai-filmmaking
category: story
---

# Music Composition

## Purpose
Write the film's original music as a data file the scaffold can render: a
score in `audio/score.yaml` with instruments, note events in seconds and the
picture's sync points. The `synth` provider plays it through instrument
samples or built-in synth voices, so every note is composed for this film
and the score can be revised like any other source file.

## Use When
- `/score`, after the music brief exists and the layout is locked.
- A cut moves and the hits must move with it.

## Inputs
- `story/music-brief.yaml` (strategy, cues, tempo and energy map).
- `3d/layout.yaml` sync points and cuts, or the edit plan's timing.
- An instrument sample library with a license that allows use (CC0 or
  similar), or none (synth voices only).
- `templates/score/score.yaml`, `schemas/score.schema.json`.

## Process
1. Convert each sync frame to seconds: `t = (frame - frame_start) / fps`.
   List the hits before writing a note.
2. Sketch the shape per cue: where tension holds, where it turns, where it
   resolves. Tie each turn to a story beat.
3. Choose instruments from what the library has. Map each one with a
   `samples` folder and a file-name `pattern` that captures note and dynamic
   (`sampler.build_map`); unpitched percussion takes a `default_note`. Use a
   `synth` voice (`bell`, `pad`, `sine`) for any color the library lacks.
4. Write motifs as short note groups, then the harmony under them. Give each
   section one idea.
5. Write `events` (instrument, start_s, duration_s, pitch, velocity, optional
   articulation and fades). Put accents exactly on the hit times.
6. Set per-instrument `gain_db`, `pan` and `reverb_send`; the mix balances
   further.
7. Fill `license_notes` with the library's name, source and license.
8. Render stems with `npm run synth -- score --workspace <ws> [--samples
   <root>]` and listen against the animatic.

## Outputs
- `audio/score.yaml` (`schemas/score.schema.json`).
- One stem per instrument in `audio/stems/`, with a generation record.

## Quality Bar
- Every sync point in the layout either has a musical event within one frame or a written reason it does not.
- Every instrument maps to samples that exist or to a synth voice.
- The license of every sample source is recorded.
- The score follows the music brief's strategy or the deviation is escalated.

## Common Failure Modes
- Wall-to-wall music that leaves no room for the effects.
- Hits computed from the wrong frame origin, one frame late everywhere.
- Sample patterns that match nothing, producing silent stems.
- Velocity flat across a phrase, so sampled strings sound mechanical.

## Related Agents
- composer
- sound-designer
- editor

## Related Commands
- /score
- /music-brief
- /final-mix

## Notes
Sample libraries provide instruments only. Pre-made loops or music are out
of bounds for an original score.
