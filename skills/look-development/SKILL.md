---
name: look-development
description: Build materials that hold up under the film's lights (wax, glass, wood, emissive flame) and check them in look stills.
origin: everything-ai-filmmaking
category: visual
---

# Look Development

## Purpose
Give every surface a material that reads as the thing it is under the shot's
actual light. Look development is done in Blender with procedural shaders
and checked in renders, because a material that looks right in a studio
turnaround can turn grey, plastic or black under a moon key.

## Use When
- `/build-3d-assets`, after the geometry passes its mesh check.
- `/light-shots`, when a material fails under one shot's lighting.
- The style bible changes a palette or a texture rule.

## Inputs
- Style bible looks (`LOOK_*`), the character and prop bibles' material notes.
- `rules/3d/look-development.md`.
- `eaf_bpy.materials`: `principled`, `wax`, `emissive`, `add_noise_variation`.

## Process
1. List each asset's materials with a model (`wax`, `wood`, `glass`, `paper`,
   `ceramic`, `metal`, `emissive`, `other`) in its asset spec.
2. Start from the physical model. Wax and skin get random-walk subsurface
   with a radius in real units; glass gets transmission and a low roughness;
   wood and paper get procedural grain or fiber.
3. Break uniformity with `add_noise_variation` on roughness and base color.
   A perfectly even surface reads as plastic at any resolution.
4. Give thin shells (eyelids, drip-arms, a cup's rim) a variant with low
   subsurface weight. Thick-volume subsurface on a thin part scatters light
   out the back and the part renders grey.
5. Build flames and glowing parts with `emissive`, and pair every visible
   flame with a real light so it actually lights its surroundings.
6. Render look stills under each shot's lighting (preview preset), not only
   in a studio. Compare against the style bible's look frames, and check fine
   patterns as a 100% crop of the closest shot: half-size stills hide moire.
7. Record material names, models and notes in the asset spec.

## Outputs
- Materials inside the asset's `.blend` and build script.
- The `materials` list of `3d/assets/<ID>.yaml`.
- Look stills in `3d/reviews/`.

## Quality Bar
- Every material is named and listed in the asset spec with its model.
- Thin parts keep their color under back light; no grey lids or arms.
- Glass shows reflections of motivated sources only, never a rig light.
- Look stills under the real shot lighting were approved by the visual-director.

## Common Failure Modes
- One subsurface material for the whole character, so thin parts go grey.
- Uniform roughness that makes wax, wood and ceramic all look like the same plastic.
- An emissive flame that glows but lights nothing.
- Judging materials only in the turnaround's studio light.
- Grain mapped to the wrong axis because the primitive was rotated when it
  was created, so the streaks run into the surface and the wood reads as cork.

## Related Agents
- modeling-artist
- lighting-td
- visual-director
- colorist

## Related Commands
- /build-3d-assets
- /light-shots

## Notes
Textures are procedural or baked in Blender. Concept references can guide
color and wear, but no generated image becomes a texture.
