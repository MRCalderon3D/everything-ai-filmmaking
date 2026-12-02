# Two first-class ways to author a 3D film

Date: 2026-12-02. Status: approved by the owner ("ve con todo").

## Intent

The owner liked both films in both A/B tests (Wick and Quack). The scaffold should offer the
scripted headless build (A) and the live MCP session (B) as equal options and let the user
pick one per project. Today the schema allows `build.method: live` on an asset and the docs
describe both approaches, but the commands assume scripts, nothing tells a live session how
to stay safe, and the checks that caught B's defects only existed as film-specific scripts in A.

## Goals

- One project-level choice, `authoring_3d: scripted | live` in `project.yaml`, default
  `scripted`, asked by `create-project` and honored by every 3D command. Assets can still
  override with `build.method`.
- Live mode gets its own conventions and tools so it is not a second-class path:
  - versioned saves, `3d/blend/<name>_v###.blend`, one per milestone;
  - performance scripts kept as text blocks in the .blend;
  - a session log whose times come from the clock, written by a script;
  - the final render always headless through `render-shots` with the GUI closed.
- A generic motion check tool that runs on any .blend in either mode: intersections
  between named objects (with allowed contact ranges), planted-foot slide, and limb
  stretch. It is driven by a `3d/checks.yaml` spec.
- An optional hand-over command, `/export-live-session`. It writes a live .blend's text
  blocks and a scene inventory into `3d/scripts/live/<blend>/` and prints a build step
  that re-runs them on the saved file.

## Non-goals

- No automatic session recorder. The log tool and the text-block export cover what the
  Quack report asked for.
- No duplicated per-mode commands.
- Export does not regenerate geometry built by one-off `execute_blender_code` calls. The
  inventory documents it, and rewriting it as build scripts stays a manual step.

## Anti-goals

- Live mode must not lose the guarantees A had: budget gate, headless final render, numeric
  checks before the final render.
- Scripted mode must not change for existing projects. A missing `authoring_3d` means scripted.

## Approaches considered

1. One project field and each 3D command describing both paths. **Chosen**: both modes stay
   equal without doubling the command roster.
2. Separate commands per mode (`/animate-shot-live`, and so on): twice the commands, and
   they drift apart.
3. Documentation only: cheap, but the commands would keep assuming scripts.

## Design

- `schemas/project.schema.json`: `authoring_3d` enum `scripted | live`.
- `create-project --pipeline 3d --authoring live|scripted`:
  - writes `authoring_3d`;
  - live sets `default_providers.render: blender-mcp` for previews; final renders stay
    headless;
  - `--authoring` without `--pipeline 3d` is an error.
- `schemas/checks-3d.schema.json` and `templates/checks-3d/checks-3d.yaml`. The
  validate-after-write hook maps `3d/checks.yaml` to the schema.
- `eaf_bpy/checks.py`: world positions of objects or pose bones, a per-frame scan, and a
  pure planted-slide function. `providers/render/blender/run_checks.py` is the runner;
  `scripts/check-3d.js` is the driver. The frame range comes from the spec, else from
  `3d/layout.yaml`. The driver writes `3d/reviews/checks.json` and exits 1 on any failure.
- `eaf_bpy/live.py`: text-block export and scene inventory.
  `providers/render/blender/export_live.py` is the runner.
- `scripts/live-session.js` with three subcommands:
  - `log` appends a clock-stamped row to `3d/reviews/session-log.md` and refuses a blend
    that does not exist or is not versioned;
  - `next` prints the next free version path;
  - `export` runs the export.
- Roster changes, with manifests, conventions, the layer READMEs and the harness sync:
  - command `export-live-session` (agents: modeling-artist, animator; skill:
    live-3d-session);
  - skill `live-3d-session`, category production;
  - rule `rules/3d/live-sessions.md`;
  - schema `checks-3d`;
  - scripts `check-3d.js` and `live-session.js`.
- The 3D commands (`project-init`, `layout-3d`, `build-3d-assets`, `rig-characters`,
  `animate-shot`, `light-shots`, `render-shots`) read `authoring_3d` and describe both paths.
  `animate-shot` and `render-shots` require a passing `check-3d` before the final render.
- Docs: `docs/3d-animation-workflow.md` gets a "Choosing how to author" section, a live-session
  section and the checks. The README and `docs/getting-started.md` get matching mentions,
  staged without the owner's unrelated edits.

## Left to the builder

Exact inventory fields, the session-log table layout (it matches Quack B's log), and the
default plant height (2 mm) and slide threshold (0.5 mm).
