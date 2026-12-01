# Look Development

## Purpose

Make materials read as what they are under the film's actual lighting, and
keep them traceable to the style bible.

## Scope

3D layer (`pipeline: 3d`). Applies to every material on an asset, the
`materials` list in its spec, and look stills.

## Core Principles

- Materials are procedural or baked in Blender. No generated image becomes a texture.
- A material is approved under the shot lighting where it appears, not only in a studio turnaround.
- Every material is named and listed in the asset spec with its model
  (`wax`, `wood`, `glass`, `paper`, `ceramic`, `metal`, `emissive`, `other`).

## Surfaces

- Organic and translucent materials (wax, skin) use subsurface scattering
  with a radius in real units.
- Thin shells on a subsurface body (lids, drip-arms, ears, rims) MUST use a
  low-subsurface variant. Full subsurface on a thin part scatters light out
  the back and renders grey.
- Large uniform surfaces SHOULD carry noise variation in roughness or color
  (`materials.add_noise_variation`). Perfectly even values read as plastic.
- Procedural grain (wood, fiber) MUST run along the part's real grain in its local
  coordinates. A primitive rotated at creation has local axes that differ from
  world axes, and a ring needs coordinates that follow its circumference.
- Fine procedural patterns MUST be checked at 100% in the closest, brightest
  shot where they appear. High-distortion wave textures at a fine scale read
  as knitted cloth and moire, and no frame metric flags it.
- Emissive parts that the story treats as light sources (flames, lamps) MUST
  be paired with a real light so they light the scene.

## Glass and Reflections

- Glass and glossy eyes reflect only motivated sources. A rig light seen in a
  reflection is a defect (see `lighting-rendering.md`).
- Rain, dirt or cracks on glass are shader or geometry detail, never a
  painted overlay.

## Validation

- Look stills per shot are approved by the visual-director before the final render.
- Frame review flags materials that change brightness across a shot without a lighting event.
- The asset spec's `materials` list is checked against the materials in the file at review.
