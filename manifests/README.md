# manifests/

Machine-readable index of the scaffold. These files are the **source of truth**
for validation (`npm run validate`), installers (`scripts/install.js`), and
harness generation (`scripts/sync-harnesses.js`). Rosters live here, not in
prose — `docs/conventions.md` describes the contract, these files enforce it.

## Files

| File | Contents |
|---|---|
| `agents.json` | Every agent in the roster: `name`, `file`, `description`. |
| `commands.json` | Every command: `name`, `file`, `description`, plus `agents[]` and `skills[]` mirroring the command → agent → skill map in `docs/conventions.md`. |
| `skills.json` | Every skill: `name`, `file`, `description`, `category` (story · visual · production · generation · post). |
| `image-providers.json` | Image backends (fal, replicate, comfyui, harness-native): `id`, `file`, `label`, `env`, `capabilities`. |
| `video-providers.json` | Video backends (veo, kling, runway, seedance, fal, manual, comfyui): same shape, capabilities include `maxDurationSeconds`, `startEndFrames`, `audio`, and optionally `referencesVia: "keyframes"` for keyframe-conditioned providers. |
| `audio-providers.json` | Audio backends (elevenlabs, fal, local, synth): same shape. |
| `render-providers.json` | Render backends for `pipeline: 3d` (blender-headless, blender-mcp): same shape, capabilities list `engines`, `devices` and `live`. |
| `profiles.json` | Install profiles (`full`, `writing-room`, `previs`, `generation`, `animation-3d`) listing included commands/agents/skills. Consumed by `scripts/install.js`. |
| `harnesses.json` | Per-harness wrapper strategy (target dir, how commands/agents/skills/rules map, frontmatter handling). Consumed by `scripts/sync-harnesses.js`. |

## Invariants (enforced by `npm run validate`)

- Every `name`/`id` matches the rosters in `docs/conventions.md` exactly.
- Every `file` path exists on disk.
- `commands.json` `agents[]`/`skills[]` match each command's
  `## Invokes Agents` / `## Required Skills` sections.
- Provider `id`, `env`, and `capabilities` deep-equal what the provider module
  exports.
- Profile members reference roster names only.

## Editing

Roster changes touch three places: the markdown/JS file, the matching manifest
here, and `docs/conventions.md`. Provider `capabilities` are hard limits that
`compile()` and validation check prompt packages against — keep them honest.
