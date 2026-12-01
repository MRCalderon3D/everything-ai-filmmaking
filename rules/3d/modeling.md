# Modeling

## Purpose

Keep 3D assets buildable, measurable and faithful to the bibles: every
on-screen object is built from scratch, at real scale, by a process that can
be repeated or at least audited.

## Scope

3D layer, loaded when `project.yaml` sets `pipeline: 3d`. Applies to
characters, sets and props in `3d/`, their build scripts and steps, saved
session files, and `3d/assets/*.yaml` specs.

## Core Principles

- The bible and the approved concept references are the source of truth for
  shape and proportion. A model that disagrees with them is wrong until the
  bible changes.
- Every asset has an `asset-3d` spec that says how it was built
  (`build.method: scripted | live`), where its outputs are, and what its
  quality checks measured.
- Build at real scale, in meters. Depth of field, subsurface radius and light
  falloff all depend on it.
- Nothing pre-made reaches the screen. Concept images, downloaded models and
  generated meshes are references at most.

## Construction

- Scripted assets live in `3d/scripts/` and run as steps in `3d/build.yaml`
  through `blender-run`. Steps MUST declare their `outputs` and every extra
  file they read in `inputs`, so the cache reruns them when those change.
- Build steps run with `--factory-startup`. Scripts MUST NOT depend on user
  add-ons or preferences.
- Scripts read YAML specs through the JSON mirror in `3d/.json/` that
  `blender-run` writes; Blender's Python has no YAML parser.
- Live assets are saved as versioned files (`3d/blend/<name>_v###.blend`)
  after each milestone, with a session log of what changed.
- Film-specific values (dimensions, colors, names) stay in workspace scripts.
  Shared helpers in `eaf_bpy` stay generic and tested.

## Topology

- Deforming meshes MUST report zero non-manifold edges in `geo.check_mesh`.
- Character parts that read as one body (arms, feet, drips) SHOULD be fused
  with a voxel remesh so no seam shows where they meet.
- Edge loops sit where the rig bends; faces with extreme aspect ratios are
  fixed or justified in the spec.
- Detail goes where the closest camera looks.

## Validation

- The validate-after-write hook checks `3d/assets/*.yaml` against `asset-3d` on every write.
- `geo.check_mesh` numbers are recorded in `quality_checks` and re-run on rebuild.
- Turnarounds (`review.turnaround`) are reviewed next to the concept sheet by
  the character-designer or production-designer before approval.
