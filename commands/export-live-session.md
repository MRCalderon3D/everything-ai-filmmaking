---
description: Export a live session's text blocks and scene inventory into 3d/scripts/live/ and propose build steps that re-run them.
---

# /export-live-session

## Purpose

Hand a live MCP session over to files. The performance code a live session keeps in
text blocks inside the `.blend` becomes versioned `.py` files, and a `scene.json`
inventory records objects, parents, modifiers, materials, custom properties,
animation ranges and markers. The command also prints `3d/build.yaml` steps that
re-run those scripts on the saved file, so later changes can go through
`blender-run`.

## Use When

- A live film is finished and will be revised, rebuilt or reused.
- The project switches an asset or the whole film from `live` to `scripted`.
- Before deleting or archiving old session versions.

## Inputs

- `workspace` (path, required).
- `blend` (path, required): the versioned file to export, usually the latest in the session log.
- `out` (path, optional): default `3d/scripts/live/<blend name>/`.

## Invokes Agents

- modeling-artist
- animator

## Required Skills

- live-3d-session

## Process

1. Confirm `blend` is the last file in `3d/reviews/session-log.md` (or say why not).
2. Run `npm run live -- export --workspace <ws> --blend <blend>`. If its folder already
   holds an export, the run stops: pass `--force` to replace it (hand edits to those
   scripts are lost; other files stay) or `--out` a new folder.
3. Read the exported scripts. Mark which ones redo work (bakes, light keys) and which
   are helper libraries other blocks `exec()`.
4. If the project will keep building from scripts, copy the useful printed steps into
   `3d/build.yaml`. Make each kept script save its result to the step's output, and run
   `npm run blender:run -- --workspace <ws> --dry-run` to see the plan.
5. Geometry made by one-off `execute_blender_code` calls is not in any text block. Use
   `scene.json` to list what would need a build script, and record that list in
   `3d/reviews/session-log.md`.
6. Log the export with `npm run live -- log --milestone "Exported to scripts" --blend <blend>`.

## Outputs

- `3d/scripts/live/<blend name>/*.py` (one per non-empty text block).
- `3d/scripts/live/<blend name>/scene.json`.
- Optional new steps in `3d/build.yaml`.

## Notes

- The export reads the file headless with `--factory-startup` and never changes it.
- Exported steps keep `blend_in` on the live file, so text blocks they `exec()` still resolve.
- Related: `/build-3d-assets`, `/animate-shot` (live mode), `rules/3d/live-sessions.md`.
