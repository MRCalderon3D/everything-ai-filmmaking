---
name: 3d-modeling
description: Model characters, sets, and props in Blender from code at real scale, with mesh checks and turnarounds.
origin: everything-ai-filmmaking
category: visual
---

# 3D Modeling

## Purpose
Build every on-screen object of a `pipeline: 3d` film from scratch, as
geometry that renders well up close and survives rigging. The model answers
to the bible and the concept references, and its quality is measured: a
mesh check, a turnaround and a recorded asset spec.

## Use When
- `/build-3d-assets` for characters, sets and props.
- A late design change reaches an existing asset (rebuild through its step).
- Frame review traces a defect to geometry (faceting, a seam, an intersection).

## Inputs
- Character, location and prop bibles; registered concept references
  (`role: concept_reference`, `on_screen: false`).
- `3d/layout.yaml` for the asset's size in frame and the closest camera.
- `rules/3d/modeling.md`, `rules/3d/look-development.md`.
- `eaf_bpy.geo` and `eaf_bpy.materials` (`providers/render/blender/eaf_bpy/`).

## Process
1. Measure first. Write the asset's real dimensions in meters and find the
   tightest shot it appears in; that shot sets the detail budget.
2. Pick the construction per part. Use `geo.lathe` for turned forms (a candle
   body, a cup), `geo.sweep` for tubes with varying radius (a drip, a wick, a
   handle), and `geo.subd_mesh` for hand-placed cages that subdivide into
   soft forms. Crease the edges that must stay sharp.
3. Fuse character parts with a voxel remesh (Remesh modifier, `VOXEL` mode,
   voxel size well under the smallest feature) so arms and feet grow out of
   the body instead of sitting on it. Keep eyes, lids and mouth parts
   separate when they need their own material or shape keys.
4. Build sets as a contained stage: only what the cameras in the layout see,
   plus what casts shadow or bounce light into frame.
5. Assign materials through the `look-development` skill; keep material
   values in the script, not in `eaf_bpy`.
6. Run `geo.check_mesh` on every mesh. Non-manifold edges go to zero; faces
   with an aspect ratio above the spec's `max_aspect` are fixed or justified.
7. Render a turnaround with `review.turnaround` (four or more angles, studio
   light) and lay it next to the concept turnaround. Fix proportion before
   detail.
8. Wire the script as a step in `3d/build.yaml` with its `outputs` and any
   `inputs` it reads, then build with `npm run blender:run -- --workspace <ws>
   --step <name>`. In a live MCP session, save the `.blend` after each
   milestone instead.
9. Write `3d/assets/<ID>.yaml` with build method, outputs, materials and the
   check numbers.

## Outputs
- `3d/scripts/<asset>.py` and its build step, or a saved session `.blend`.
- `3d/blend/<asset>.blend`.
- `3d/assets/<ID>.yaml` (`schemas/asset-3d.schema.json`).
- `3d/reviews/turn_<asset>.png`.

## Quality Bar
- `check_mesh` reports zero non-manifold edges on every deforming mesh.
- The turnaround matches the concept on silhouette and proportions at every angle.
- Scale is real: a ruler object of known size sits beside the asset in the turnaround or the spec states the measured height.
- Nothing in the script hardcodes another film's names or values into shared code.

## Common Failure Modes
- Parts that touch but do not join: a visible seam where an arm meets the body. Voxel-remesh them.
- Modeling at an arbitrary scale, then fighting depth of field and subsurface radius for the rest of the film.
- Detail spent where no camera goes while the close-up asset stays faceted.
- A turnaround judged on its own instead of next to the concept sheet.
- A build that depends on the user's Blender add-ons. Build steps run with `--factory-startup`; scripts must not rely on anything else.

## Related Agents
- modeling-artist
- character-designer
- production-designer
- rigging-td

## Related Commands
- /build-3d-assets
- /rig-characters
- /frame-review

## Notes
Scripts read YAML specs through the JSON mirror `blender-run` writes to
`3d/.json/`, because Blender's Python has no YAML parser. Concept images are
references only and never textures.
