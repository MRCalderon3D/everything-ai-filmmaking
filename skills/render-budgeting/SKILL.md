---
name: render-budgeting
description: Benchmark sample frames, extrapolate the final-render time, and tune settings until the film fits its hour cap.
origin: everything-ai-filmmaking
category: production
---

# Render Budgeting

## Purpose
Know what the final render will cost before starting it. A few frames per
shot at final settings predict the whole film; the estimate gates the final
render, and every second of final rendering, re-renders included, counts
against `render.budget_hours`.

## Use When
- Before the first final render of a `pipeline: 3d` film.
- After any change to samples, resolution, volumes or lights that affects cost.
- Before re-rendering shots after frame review.

## Inputs
- Benchmark render jobs (`3d/render-jobs/*.yaml` with `preset: benchmark` and a few `frames`).
- `project.yaml` `render.budget_hours`.
- `rules/3d/render-budget.md`; `scripts/render-budget.js`, `scripts/render-shots.js`.

## Process
1. Write one benchmark job per shot with its first, middle and last frame at
   final settings. A final job without a benchmark job for its shot stops the
   estimate, and the final render refuses any shot the estimate left out. Pick extra frames where the shot is heaviest (volume,
   depth of field, many lights).
2. Run `npm run render:budget -- --workspace <ws> --benchmark`. The script
   takes the larger of the mean and median seconds per frame per shot,
   multiplies by a safety factor (1.10 by default), extrapolates to every
   frame, and writes `3d/reviews/budget.json`. It exits 2 when the estimate
   is over the cap.
3. Leave headroom for fixes: aim the first full pass at about three quarters
   of the cap.
4. If over, tune in this order: adaptive threshold and samples, volume step
   size, light count and light tree, denoiser inputs, then resolution
   percentage. Cutting a visible effect (motion blur, haze, depth of field)
   is a creative decision for the showrunner.
5. Re-run the benchmark after each change until `withinCap` is true.
6. Run finals with `npm run render:shots -- --workspace <ws>`. The gate adds
   the time already logged in `3d/reviews/render-log.json` to the estimate.
7. For re-renders, pass `--shot` with only the affected shots. Use `--force`
   only with a written owner decision.

## Outputs
- `3d/reviews/budget.json` (per-shot seconds per frame, total, `withinCap`).
- `3d/reviews/render-log.json` (every final render's measured time).

## Quality Bar
- A budget estimate exists and is under the cap before the first final frame renders.
- Benchmark frames include each shot's heaviest moment.
- The logged total, re-renders included, stays under the cap.

## Common Failure Modes
- Benchmarking only the first frame of each shot and missing the heavy end.
- Spending the whole cap on the first pass and having nothing left for fixes.
- Re-rendering whole shots to fix a few frames.
- Treating `--force` as a convenience flag.

## Related Agents
- lighting-td
- production-qa
- showrunner

## Related Commands
- /render-shots
- /light-shots
- /frame-review

## Notes
Encoding and the conform do not count against the cap. Keep the machine
free of other heavy work during benchmarks and finals so timings compare.
