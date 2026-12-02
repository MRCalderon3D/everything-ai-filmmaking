# 3D authoring modes implementation plan

> Executed inline (superpowers:executing-plans). Steps use checkbox syntax.

**Goal:** Make scripted headless and live MCP authoring equal, user-chosen options per project.

**Spec:** `docs/superpowers/specs/2026-12-02-3d-authoring-modes-design.md`

## Global constraints

- Node >= 18, CommonJS, zero runtime dependencies in `scripts/` and `providers/`.
- English in the repo. Docs follow the humanizer rules. No AI co-author trailer in commits.
- Roster changes touch the file, the manifest and `docs/conventions.md`, then `npm run sync:harnesses`.
- Never stage the owner's unrelated edits in README.md, docs/getting-started.md, .gitignore.
- A project without `authoring_3d` behaves exactly as before (scripted).

## Review focus

- `create-project --authoring` given without `--pipeline 3d`, or with a bad value, must fail.
- `check-3d` with no layout and no `frames` in the spec must fail clearly, not scan frame 0..0.
- A foot that never touches its lowest height (always airborne) must not report slide.
- `live-session log --blend` on a missing or unversioned file must refuse without writing.
- `export` of a .blend with no text blocks still writes the inventory.

## Tasks

### Task 1: project field and create-project
- [ ] Test (create-project.test.js): `buildProjectYaml(t, tpl, {pipeline:'3d', authoring:'live'})` has
      `authoring_3d: live` and `render: blender-mcp`; scripted gives `authoring_3d: scripted` and
      `blender-headless`; `authoring` with `pipeline:'generative'` throws; bad value throws.
- [ ] Test (schema-validator.test.js): project with `authoring_3d: live` validates; `authoring_3d: gui` fails.
- [ ] Implement in schema, `scripts/create-project.js` (`--authoring`), template comment.

### Task 2: motion checks
- [ ] bpy test `tests/bpy/test_checks.py`: `planted_slide` on a synthetic track; `scan` finds an
      intersection outside the allowed range and none inside it; limb stretch over a threshold fails.
- [ ] Implement `eaf_bpy/checks.py`, `providers/render/blender/run_checks.py`.
- [ ] JS test `tests/check-3d.test.js`: `resolveSpec` frame range from spec, then layout, else throws;
      empty spec throws; `summarize` lists failures.
- [ ] Implement `scripts/lib/checks-3d.js`, `scripts/check-3d.js`, `schemas/checks-3d.schema.json`,
      `templates/checks-3d/checks-3d.yaml`, hook mapping, `SCHEMA_NAMES`, `npm run check:3d`.

### Task 3: live session tools
- [ ] bpy test `tests/bpy/test_live.py`: `export_texts` writes one `.py` per non-empty block;
      `inventory` lists objects with parents, modifiers, materials and animation ranges.
- [ ] Implement `eaf_bpy/live.py`, `providers/render/blender/export_live.py`.
- [ ] JS test `tests/live-session.test.js`: `formatStamp`, `appendRow` creates the header once,
      `versionOf`, `nextVersionPath`, `checkBlend` refusals, `buildStepSnippet`.
- [ ] Implement `scripts/lib/live-session.js`, `scripts/live-session.js`, `npm run live`.

### Task 4: roster and command text
- [ ] `rules/3d/live-sessions.md`, `skills/live-3d-session/SKILL.md`, `commands/export-live-session.md`.
- [ ] Manifests (commands, skills, animation-3d profile), conventions (rosters, counts, map, scripts,
      tree), roster test counts.
- [ ] Both paths in project-init, layout-3d, build-3d-assets, rig-characters, animate-shot,
      light-shots, render-shots; agents modeling-artist, rigging-td, animator, lighting-td.
- [ ] `npm run sync:harnesses`.

### Task 5: docs and verification
- [ ] 3d-animation-workflow.md, README, getting-started, commands/skills/rules/schemas/templates READMEs.
- [ ] `npm test`, bpy tests, `npm run validate`; run `check-3d` on Quack A and B and `export` on B v007.
- [ ] Commit; whole-branch review by a fresh reviewer; one fix pass.
