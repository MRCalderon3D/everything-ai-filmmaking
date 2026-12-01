---
description: Measure every rendered frame, flag noise, fireflies, clipping, banding, and flicker, and run the human review.
---

# /frame-review

## Purpose

Find the defects in a rendered film before delivery. The script measures
every frame and builds contact sheets; then the frames around each finding,
and every cut, are looked at at full resolution. Fixes go back through the
owning agent and the budget gate; what remains is logged.

## Use When

- After a final render or a re-render.
- Before `/final-mix` conforms the delivery file.

## Inputs

- `workspace` (path, required).
- `frames` (path, required): the rendered frames folder.
- `every` (integer, optional): measure every Nth frame for a quick pass; default every frame.

## Invokes Agents

- production-qa
- lighting-td
- animator

## Required Skills

- frame-review
- self-evaluation

## Process

1. Run `npm run frames:review -- --workspace <ws> --frames <dir>`.
2. Read `3d/reviews/<stamp>-frames.yaml` and the per-shot contact sheets.
3. Look at full-resolution frames around each finding and at every cut.
4. Assign each defect: sampling and light to the lighting-td, motion and
   contacts to the animator, geometry and materials to the modeling-artist.
5. Fix causes, then re-render only affected shots through `/render-shots`.
6. Review the re-rendered frames the same way.
7. Write `3d/reviews/final.md` with the remaining defects, frames and severity.

## Outputs

- `3d/reviews/<stamp>-frames.yaml`, `3d/reviews/<stamp>-sheets/`.
- `3d/reviews/final.md`.

## Notes

- The script exits 1 when it has findings; that is a prompt to look, not a verdict.
- Lighting events and cuts come from `3d/layout.yaml`; undeclared flashes show up as flicker.
- Related: `/render-shots`, `/final-mix`.
