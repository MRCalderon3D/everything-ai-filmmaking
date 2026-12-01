# Render Budget

## Purpose

Treat final-render time as a hard budget, the way `common/cost-control.md`
treats money: estimate before spending, gate the spend, log every second.

## Scope

3D layer (`pipeline: 3d`). Applies to benchmark and final render jobs,
`3d/reviews/budget.json`, `3d/reviews/render-log.json`, and re-renders.

## Core Principles

- `render.budget_hours` in `project.yaml` caps the total final-render time,
  re-renders included. Encoding and the conform do not count.
- No final render starts without a benchmark estimate under the cap.
- The first full pass leaves room for fixes (aim for about three quarters of the cap).

## Estimating

- Benchmark jobs (`preset: benchmark`) render a few frames per shot at final
  settings, including each shot's heaviest frames.
- `render-budget.js` extrapolates with a safety factor (default 1.10) and
  exits 2 when the estimate is over the cap.
- Any change that affects cost (samples, resolution, volumes, lights) is followed by a new benchmark.

## Spending

- `render-shots.js` refuses to start unless the estimate plus the logged time fits the cap.
- `--force` overrides the gate only with a written owner decision.
- Re-renders cover only the shots or frames that need them.
- Settings are tuned before story-visible effects are cut. Dropping motion
  blur, volume or depth of field is the showrunner's call.

## Validation

- `3d/reviews/budget.json` exists with `withinCap: true` before the first final job's record.
- `3d/reviews/render-log.json` totals stay under the cap; production-qa checks it at the frame-review gate.
