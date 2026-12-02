---
description: Build 3D characters, sets, and props as scripted build steps, with mesh checks, materials, and turnarounds.
---

# /build-3d-assets

## Purpose

Turn the approved bibles and concept references into Blender assets for a
`pipeline: 3d` project. Each asset gets a build script (or a saved live
session), a material set, a mesh check, a turnaround compared with the
concept sheet, and an `asset-3d` spec that records all of it.

## Use When

- Preproduction is done: bibles approved, concept references registered,
  `3d/layout.yaml` locked so asset scale and the closest camera are known.
- An approved design change must reach an existing asset.
- Frame review traces a defect to geometry or a material.

## Inputs

- `asset` (ID, optional): one `CHAR_*`, `LOC_*` or `PROP_*`; default all assets in the bibles.
- `method` (string, optional): `scripted` or `live`. Default: `authoring_3d` in `project.yaml`, else `scripted`.
- `workspace` (path, required): the workspace root with `project.yaml` (`pipeline: 3d`).

## Invokes Agents

- modeling-artist
- character-designer
- production-designer

## Required Skills

- 3d-modeling
- look-development

Live mode also follows `live-3d-session`.

## Process

1. Read `project.yaml` and stop if `pipeline` is not `3d`. Load `rules/3d/`.
   Read `authoring_3d` in `project.yaml` (default `scripted`; an asset's `build.method` overrides it).
2. For each asset, read its bible entry, concept references and the shots it
   appears in. Write its real dimensions down.
3. Scripted: write `3d/scripts/<asset>.py` with `eaf_bpy.geo` and
   `eaf_bpy.materials`, add a step to `3d/build.yaml` (`script`, `outputs`,
   `inputs`, `deps`), and run `npm run blender:run -- --workspace <ws> --step
   <name>`. Live: build in the MCP session, `look` at it through a lookdev
   camera, save the next version (`npm run live -- next --name <asset>`) after
   each milestone, and log it (`npm run live -- log --milestone ... --blend ...`).
4. Run `geo.check_mesh` and fix until the spec's `quality_checks` hold.
5. Render a turnaround (`review.turnaround`, as its own build step, or called
   in the session on the saved version) and
   review it with the character-designer or production-designer next to the
   concept sheet.
6. Write `3d/assets/<ID>.yaml` and validate it against `asset-3d`. Run the
   self-evaluation gates, then submit for approval.

## Outputs

- `3d/scripts/<asset>.py` and `3d/build.yaml` steps (scripted), or
  `3d/blend/<asset>_v###.blend` versions and rows in `3d/reviews/session-log.md` (live).
- `3d/blend/<asset>.blend`.
- `3d/assets/<ID>.yaml` (`schemas/asset-3d.schema.json`).
- `3d/reviews/turn_<asset>.png`.

## Notes

- Build steps run Blender with `--factory-startup`, so user add-ons never load
  and every machine builds the same file.
- Concept images are references only; nothing generated becomes geometry or a texture.
- Related: `/layout-3d` (sets scale and cameras first), `/rig-characters`
  (consumes the meshes), `/light-shots` (judges materials under shot light).
