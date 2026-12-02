# Live Sessions

## Purpose

Make a live MCP session as safe as a scripted build. In a live session the saved
`.blend` is the source and no script can rebuild it, so the guarantees come from
saving, logging and checking on a schedule.

## Scope

3D layer, for projects with `authoring_3d: live` in `project.yaml` and for any asset
with `build.method: live`. Applies to the session in a running Blender driven through
the MCP for Blender server (`execute_blender_code`, `look`), to `3d/blend/*_v###.blend`,
`3d/reviews/session-log.md`, text blocks inside the `.blend`, and `3d/scripts/live/`.

## Core Principles

- Pick the mode once per project. `authoring_3d` is the default for every asset, and an
  asset that goes the other way says so in its `build.method`. A missing `authoring_3d`
  means scripted.
- Preproduction, the locked layout, render jobs, the budget gate, frame review and audio
  are the same in both modes. Only how the `.blend` gets made differs.
- Undo history and the running Blender are not storage. Anything not saved to a versioned
  file does not exist.

## Saving

- Start from a copy of the layout file saved as `3d/blend/<name>_v000.blend` or `_v001`.
- Save a new version after every milestone (characters, set, rig, animation, light, each
  fix pass) to the path `npm run live -- next --name <name>` prints. Never overwrite a
  logged version.
- Save with `bpy.ops.wm.save_as_mainfile(filepath=..., copy=True)` when the session should
  stay on the working file, and confirm the file exists before logging it.

## Session log

- Every milestone gets a row through `npm run live -- log --milestone ... --blend ...`.
  The script takes the time from the clock. Times typed from memory are not accepted.
- A row says what changed and what was fixed after `look`, in enough detail that someone
  else could repeat the decision.

## Code inside the session

- Code that will run more than once (performance bakes, light keys, look-dev sweeps) lives
  in a named text block in the `.blend` and is re-run from there. One-off fixes may go
  straight through `execute_blender_code`.
- A bake MUST read its base values from stored properties, never from the current state
  the last bake left behind.
- Parent to new objects only after `view_layer.update()`, or set the parent inverse from
  known rest positions. Fresh objects report a stale world matrix until the depsgraph runs.
- Lookdev goes through a dedicated camera. The `look` tool's rendered angles ignore the
  viewport.

## Checks and rendering

- `3d/checks.yaml` lists the contacts, feet and limbs to check. `npm run check:3d` MUST
  pass on the latest version before the benchmark and again before the final render.
- Final renders run headless through `render-shots` on a saved version, with the GUI
  Blender closed so the two do not share the GPU. `blender-mcp` is for previews and look
  stills only.
- A fix after the final render is a new version, a new log row, a check run and a
  re-render of the shots it touches.

## Hand-over

- When a live film will be revised, rebuilt or reused, run `/export-live-session`: the text
  blocks become files in `3d/scripts/live/<blend>/` with a `scene.json` inventory, and the
  printed steps can go into `3d/build.yaml`.

## Validation

- `npm run check:3d` writes `3d/reviews/checks.json` and exits 1 on a failure.
- `3d/assets/*.yaml` for live assets list their versioned files in `build.outputs`.
- Production-qa compares the session log's last file with the `blend` in every final
  render job before `render-shots` starts.
