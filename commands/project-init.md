---
description: Scaffold a production/ workspace with project metadata, directory skeleton, and starter templates.
---

# /project-init

## Purpose

Create the `production/` workspace that every other command reads from and
writes to. Establishes project identity (title, format, aspect ratio, target
runtime, default providers), the canonical directory layout, and empty starter
files so downstream commands never have to guess where anything lives.

## Use When

- Starting a new film project from scratch, before any script work.
- Adopting an existing script into the scaffold — run this first, then
  `/script-analyze`.
- A workspace is missing directories or `project.yaml` is invalid and needs to
  be re-scaffolded (existing files are never overwritten without confirmation).

## Inputs

Anything not provided is ASKED in one batched interview, each question
offering a recommended default (`rules/common/ask-dont-assume.md`) — never
silently defaulted:

- `title` (string): working title of the project.
- `production_type`: `cinema` | `commercial` — selects the rules layer.
- `format`: cinema: `short` | `feature` | `series` · commercial: `spot` |
  `social` | `branded-content` | `music-video`.
- `aspect_ratio`: must be supported by the video provider; commercial
  projects define per-platform `deliverables[]` instead of a single answer.
- `target_runtime` (duration): e.g. `40s`, `12m`.
- `lens_kit`: allowed focals + glass character (suggest `[28, 50, 85]`
  spherical as the starting kit).
- `pipeline`: `generative` (default) | `3d` (Blender: `rules/3d/` and the 3D commands).
- `authoring_3d` (3d only): `scripted` (default; bpy scripts as build steps, run
  headless, rebuildable from nothing) | `live` (an assistant drives a running
  Blender through the MCP server; versioned `.blend` files are the source). Live
  reached a finished film sooner in the A/B tests; scripted needed fewer fixes after
  the final render. `create-project --pipeline 3d --authoring <mode>` writes it.
- `image_provider` / `video_provider` / `audio_provider`: from
  `manifests/*-providers.json` — including the no-API paths
  (`harness-native` image, `manual` video, `local` audio).

## Invokes Agents

- showrunner
- production-qa

## Required Skills

- production-orchestration

## Process

1. Confirm there is no existing valid `production/project.yaml`; if one exists,
   report its state and stop unless the user explicitly asks to repair.
2. showrunner interviews for ALL missing inputs in one batched pass — each
   question offers a recommended default the user can accept in a word
   (`rules/common/ask-dont-assume.md`) — and records intent, logline, and
   audience in the project file. Answers become canon: downstream commands
   read them instead of re-asking.
3. Create the directory skeleton: `story/`, `characters/`, `locations/`,
   `props/`, `scenes/`, `shots/`, `references/`, `prompts/`, `generations/`,
   `continuity/`, `edit/`.
4. Write `project.yaml` and copy starter templates (treatment stub, empty
   reference manifest, global continuity state).
5. production-qa validates `project.yaml` against its schema and verifies the
   layout matches `docs/conventions.md`; report any drift before finishing.

## Outputs

- `production/project.yaml` — validates against `schemas/project.schema.json`.
- `production/story/treatment.md` — starter stub (human document, no schema).
- `production/references/manifest.yaml` — empty approved-asset manifest.
- `production/continuity/continuity-state.yaml` — empty global state,
  validates against `schemas/continuity-state.schema.json`.
- Full directory skeleton per the `production/` layout in `docs/conventions.md`.

## Notes

- This command generates nothing and costs nothing; it is safe to run first in
  every project.
- Provider defaults set here are inherited by `/smart-shot`,
  `/generate-keyframes`, and `/generate-clips`; change them in `project.yaml`,
  not in individual prompts.
- Next step: put your screenplay at `production/story/script.fountain` and run
  `/script-analyze`. For a fully guided pipeline, see `/full-production`.
