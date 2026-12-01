---
name: frame-review
description: Review rendered frames with measured checks and contact sheets, then by eye at full resolution, and log what remains.
origin: everything-ai-filmmaking
category: post
---

# Frame Review

## Purpose
Find every defect in the rendered frames before delivery. A script measures
each frame and narrows the search; a person (or the assistant) then looks at
contact sheets and at full-resolution frames around every finding. What is
not fixed gets written down.

## Use When
- `/frame-review`, after a final render or a re-render.
- Before the conform, and before any claim that a film is finished.

## Inputs
- Rendered frame folders.
- `3d/layout.yaml` (cuts and lighting events, so intended changes are not flagged).
- `scripts/frame-review.js`; `eaf_bpy.review` (`frame_stats`, `contact_sheet`).

## Process
1. Run `npm run frames:review -- --workspace <ws> --frames <dir>`. It measures
   noise, fireflies, clipped pixels, banding and mean luminance per frame, and
   flags flicker between consecutive frames except across cuts and inside
   declared events.
2. Read the findings report (`3d/reviews/<stamp>-frames.yaml`) grouped by check.
3. Open the contact sheet of every shot (`3d/reviews/<stamp>-sheets/`) and
   look for what the numbers miss: intersections, a missing object, a wrong
   pose, a light showing in glass.
4. Open full-resolution frames around each finding and at each cut, and
   100% crops of textured surfaces (wood, fabric, paint) in the closest,
   brightest shot. Moire and a material that reads wrong pass every metric.
5. Trace each defect to its cause: sampling or light (lighting-td), material
   (modeling-artist), motion or contact (animator).
6. Fix the cause, re-render only the affected frames or shots through the
   budget gate, and review them again.
7. Stop at the number of fix passes the budget allows. Log remaining defects
   in `3d/reviews/final.md` with frame numbers and severity.

## Outputs
- `3d/reviews/<stamp>-frames.yaml` findings and per-shot contact sheets.
- `3d/reviews/final.md`: remaining defects, honestly stated.

## Quality Bar
- Every frame was measured, and every shot's contact sheet was looked at.
- Every finding is fixed, waived with a reason, or logged in `final.md`.
- No re-render happened without a budget check.

## Common Failure Modes
- Treating zero findings as a clean film. The script does not see a wrong pose.
- Raising thresholds until the report is empty.
- Lightning or flashes not declared in the layout, flooding the report with false flicker.
- Re-rendering a whole shot to fix three frames.
- Missing a procedural texture that moires or reads as the wrong material
  (wood grain that looks like knitted cloth). The metrics stay clean.

## Related Agents
- production-qa
- lighting-td
- animator
- modeling-artist

## Related Commands
- /frame-review
- /render-shots
- /final-mix

## Notes
The script narrows the review; it does not replace it. Default thresholds
are in `scripts/lib/frame-review.js`.
