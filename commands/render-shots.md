---
description: Benchmark the render budget, then run the gated final render and log every second it takes.
---

# /render-shots

## Purpose

Run the film's final render inside its hour cap. A benchmark predicts the
total first; the final render starts only when the estimate plus the time
already spent fits `render.budget_hours`. Every final render is logged, so
re-renders draw from the same budget.

## Use When

- Every shot has approved look stills and render jobs.
- Frame review asks for re-renders of specific shots.

## Inputs

- `workspace` (path, required).
- `shot` (list of SH_ID, optional): re-render only these shots.
- `cap_hours` (number, optional): default `project.yaml` `render.budget_hours`.
- `force` (bool, optional, default false): start despite the gate. Needs a written owner decision.

## Invokes Agents

- lighting-td
- production-qa

## Required Skills

- render-budgeting
- lighting-rendering

## Process

1. Run `npm run render:budget -- --workspace <ws> --benchmark`. Read
   `3d/reviews/budget.json`.
2. If the estimate is over the cap (exit code 2), tune settings per
   `render-budgeting` and benchmark again. Escalate creative cuts.
3. Production-qa confirms the gate: budget present, within cap, look stills approved.
4. Dry run: `npm run render:shots -- --workspace <ws> --dry-run` shows the
   jobs and the gate decision.
5. Final: `npm run render:shots -- --workspace <ws> [--shot ...]`. Each job
   writes a generation record and appends its time to `3d/reviews/render-log.json`.
6. Hand the frames to `/frame-review`.

## Outputs

- `3d/reviews/budget.json`, `3d/reviews/render-log.json`.
- Rendered frames under each job's `output_dir`.
- Render generation records (`kind: render`).

## Notes

- Renders go to a disk with room for them; set `output_dir` accordingly.
- Encoding and the conform are not counted against the cap.
- Related: `/light-shots` (before), `/frame-review` (after).
