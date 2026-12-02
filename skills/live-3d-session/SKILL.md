---
name: live-3d-session
description: Author 3D work live in a running Blender through the MCP server, with versioned saves, a clock-stamped log, numeric checks, and a hand-over to scripts.
origin: everything-ai-filmmaking
category: production
---

# Live 3D Session

## Purpose
Run the modeling, rigging, animation and lighting of a `pipeline: 3d` film in a
live Blender instead of as build scripts, when the project picked
`authoring_3d: live`. The session is fast because the assistant sees each change
with `look` and fixes it in place. This skill adds what a build graph would have
given for free: a file you can go back to, a record of what was decided, and
checks that run every time.

## Use When
- `project.yaml` has `authoring_3d: live`, or an asset has `build.method: live`.
- `/build-3d-assets`, `/rig-characters`, `/animate-shot` or `/light-shots` runs in live mode.
- A finished live film needs a fix pass or a hand-over (`/export-live-session`).

## Inputs
- A running Blender with the MCP for Blender add-on connected (`get_addon_status`
  reports the version and which generators are on; keep generators off unless the
  owner allows them).
- The locked `3d/layout.yaml` and the grey-box `3d/blend/layout.blend`.
- `rules/3d/live-sessions.md` and the other `rules/3d/` files.
- `eaf_bpy` on the session's `sys.path` (`providers/render/blender/`).

## Process
1. Open a copy of the layout as the first version. Get the path from
   `npm run live -- next --workspace <ws> --name <name>`, save there, and log the start
   with `npm run live -- log --workspace <ws> --milestone "Session start" --blend <path>`.
2. Build in milestones: characters, set and world, rig, animation, light. After each
   change, `look` through a lookdev camera or the shot camera and fix what you see.
3. Keep repeatable code in named text blocks (`<film>_perform_<who>`, `<film>_light`) and
   re-run them after edits. Store base values (eye scale, rest positions) as custom
   properties and read those, never the current state.
4. After each milestone, save the next version and log it with a sentence on what
   changed and what `look` caught.
5. Before the benchmark, write `3d/checks.yaml` (template in
   `templates/checks-3d/checks-3d.yaml`): every pair that could intersect, every foot,
   every leg. Run `npm run check:3d -- --workspace <ws> --blend <latest version>` and fix
   until it passes.
6. Point the render jobs at the latest version, close the GUI Blender, and hand over to
   `/render-shots` (headless).
7. For fixes after the final render, reopen the latest version, change it, save a new
   version, log it, run the checks, and re-render only the touched shots.
8. When the film will be reused, run `/export-live-session` on the final version.

## Outputs
- `3d/blend/<name>_v###.blend`, one per milestone.
- `3d/reviews/session-log.md` with clock-stamped rows.
- `3d/checks.yaml` and `3d/reviews/checks.json`.
- `3d/assets/<ID>.yaml` with `build.method: live` and the versioned outputs.

## Quality Bar
- Every row in the session log names a file that exists, and the times come from the script.
- `check:3d` passes on the version the final render jobs use.
- No final render runs from the GUI session.
- A reviewer can find, from the log alone, which version introduced a change.

## Common Failure Modes
- Parenting to an object created in the same call: its world matrix is stale until the
  depsgraph updates, so the child floats. Update the view layer first.
- Re-running a bake that reads the pose the last bake left: values drift a little each run
  (eyes that close more every pass).
- Long pauses in a walk with the foot lifted early: the foot hangs in the air. Lift it a
  few frames before the next step only.
- Checks run by hand "when remembered": the stretched march legs in the Quack test were
  found by a scan, not by eye.
- Final render started while the GUI still holds the GPU.

## Related Agents
- modeling-artist, rigging-td, animator, lighting-td, production-qa

## Related Commands
- /build-3d-assets, /rig-characters, /animate-shot, /light-shots, /render-shots,
  /export-live-session

## Notes
- The two modes were measured on two short films; see `docs/research/2026-12-wick-ab-report.md`
  and `docs/research/2026-12-quack-ab-report.md`. Live reached a first finished film sooner,
  and scripted needed fewer fix passes and can be rebuilt from nothing.
- `blender-mcp` compiles render jobs to code for the session; use it for previews only.
