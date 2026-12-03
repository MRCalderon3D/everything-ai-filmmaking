#!/usr/bin/env node
'use strict';
/**
 * create-project.js — scaffold a production/ workspace in a target project.
 *
 * Creates the canonical directory layout (docs/conventions.md) and writes
 * production/project.yaml from templates/project.yaml with the title
 * substituted ({{TITLE}}, {{PROJECT_ID}}, {{DATE}} tokens; falls back to
 * setting the parsed YAML's title field, or to a minimal project.yaml when
 * no template exists yet).
 */

const path = require('path');
const fs = require('fs');
const { ROOT, exists, readText, writeFileEnsuring } = require('./lib/fsx');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');

const HELP = `
create-project.js — scaffold production/ in a target film project.

Usage:
  node scripts/create-project.js --title "<film title>" [--target <dir>] [--pipeline generative|3d]
  node scripts/create-project.js --title "<film title>" --workspace <dir> [--pipeline 3d] [--authoring scripted|live]

Options:
  --title <text>   Film title (required). Names the workspace folder too.
  --target <dir>   Project directory (default: ./<title-slug>;
                   production/ is created inside it).
  --workspace <dir> Write the workspace straight into <dir> (no nested
                   production/), e.g. a parallel production-<slug>/ in a clone.
  --pipeline <p>   generative (default) or 3d. 3d adds the render block,
                   default_providers.render and the 3d/ + audio/ directories.
  --authoring <a>  3d only: scripted (default; bpy build steps run headless)
                   or live (a Blender session driven through the MCP server).
  --force          Overwrite an existing production/project.yaml.
  --help           Show this help.
`;

const PRODUCTION_DIRS = [
  'story', 'characters', 'locations', 'props', 'scenes', 'shots',
  'references', 'references/inbox', 'references/audio', 'references/video',
  'references/docs', 'prompts', 'generations', 'continuity', 'edit',
];

const PIPELINE_3D_DIRS = [
  '3d', '3d/scripts', '3d/blend', '3d/assets', '3d/render-jobs', '3d/reviews', '3d/logs',
  'audio', 'audio/stems', 'audio/sfx',
];

const RENDER_DEFAULTS = { engine: 'cycles', device: 'optix', budget_hours: 3, preview_samples: 32, final_samples: 256 };

/** Directories a workspace needs for the given pipeline. */
function workspaceDirs(pipeline = 'generative') {
  return pipeline === '3d' ? PRODUCTION_DIRS.concat(PIPELINE_3D_DIRS) : PRODUCTION_DIRS.slice();
}

function checkPipeline(pipeline) {
  if (pipeline !== 'generative' && pipeline !== '3d') {
    throw new Error(`pipeline must be generative or 3d (got "${pipeline}")`);
  }
}

/** Resolve the 3D authoring mode: scripted by default, only for pipeline 3d. */
function checkAuthoring(pipeline, authoring) {
  if (authoring == null) return pipeline === '3d' ? 'scripted' : null;
  if (authoring === true) throw new Error('--authoring needs a value: scripted or live');
  if (pipeline !== '3d') throw new Error(`--authoring needs pipeline 3d (got pipeline "${pipeline}")`);
  if (authoring !== 'scripted' && authoring !== 'live') {
    throw new Error(`authoring must be scripted or live (got "${authoring}")`);
  }
  return authoring;
}

/** Turn a generative project.yaml text into a 3d one, keeping its comments. */
function apply3d(text, authoring = 'scripted') {
  const r = RENDER_DEFAULTS;
  const renderProvider = authoring === 'live' ? 'blender-mcp' : 'blender-headless';
  const block = [
    'pipeline: 3d                       # generative | 3d (Blender: rules/3d/ + 3D commands)',
    `authoring_3d: ${authoring.padEnd(20)} # scripted (build steps, headless) | live (MCP session, versioned .blend files)`,
    'render:                            # 3d only: final-render settings',
    `  engine: ${r.engine}                   # cycles (the render driver supports Cycles only)`,
    `  device: ${r.device}                    # optix | cuda | cpu`,
    `  budget_hours: ${r.budget_hours}                  # hard cap on total final-render time, re-renders included`,
    `  preview_samples: ${r.preview_samples}`,
    `  final_samples: ${r.final_samples}`,
  ].join('\n');
  let out = /^pipeline:.*$/m.test(text)
    ? text.replace(/^pipeline:.*$/m, block)
    : `${block}\n${text}`;
  out = out.replace(/^[ \t]*#[ \t]*render: blender-headless.*\n/m, '');
  out = /^default_providers:.*$/m.test(out)
    ? out.replace(/^(default_providers:.*)$/m,
      `$1\n  render: ${renderProvider.padEnd(24)} # previews and look stills; final renders always run headless`)
    : `${out}\ndefault_providers:\n  render: ${renderProvider}\n`;
  return out;
}

function slugifyId(title) {
  return String(title).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'UNTITLED';
}

/** Folder-friendly slug: the project workspace directory is named after the
 * project title (production/ inside it stays fixed — it is the path contract
 * every schema, rule, and script relies on). */
function slugifyDir(title) {
  return String(title).toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'untitled';
}

function buildProjectYaml(title, templateText, { pipeline = 'generative', authoring = null } = {}) {
  checkPipeline(pipeline);
  const mode = checkAuthoring(pipeline, authoring);
  const text = buildBaseProjectYaml(title, templateText);
  return pipeline === '3d' ? apply3d(text, mode) : text;
}

function buildBaseProjectYaml(title, templateText) {
  const today = new Date().toISOString().slice(0, 10);
  const projectId = slugifyId(title);
  if (templateText) {
    let text = templateText.replace(/\r\n/g, '\n');
    const hadTokens = /\{\{(TITLE|PROJECT_ID|DATE)\}\}/.test(text);
    text = text
      .replace(/\{\{TITLE\}\}/g, title)
      .replace(/\{\{PROJECT_ID\}\}/g, projectId)
      .replace(/\{\{DATE\}\}/g, today);
    if (!hadTokens) {
      // No tokens: substitute the title/created_at lines in place so the
      // template's comments survive.
      const quoted = JSON.stringify(title);
      if (/^title:.*$/m.test(text)) {
        text = text.replace(/^title:[^\n#]*(#.*)?$/m,
          (m, comment) => `title: ${quoted}${comment ? '          ' + comment : ''}`);
      } else {
        text = `title: ${quoted}\n${text}`;
      }
      text = text.replace(/^created_at:[^\n#]*(#.*)?$/m,
        (m, comment) => `created_at: "${new Date().toISOString()}"${comment ? ' ' + comment : ''}`);
    }
    return text;
  }
  // Minimal but schema-valid project.yaml (schemas/project.schema.json).
  return yaml.stringify({
    title,
    format: 'short',
    logline: 'TODO: one-sentence logline.',
    genre: 'drama',
    aspect_ratio: '16:9',
    fps: 24,
    resolution: '1920x1080',
    default_providers: { image: 'fal', video: 'veo', audio: 'elevenlabs' },
    created_at: new Date().toISOString(),
    version: '0.1.0',
  });
}

function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  const workspace = flags.workspace && flags.workspace !== true ? String(flags.workspace) : null;
  if (workspace) flags.target = workspace;
  if ((!flags.target || flags.target === true) && flags.title && flags.title !== true) {
    // No --target: the workspace folder takes the project's name.
    flags.target = path.join('.', slugifyDir(String(flags.title)));
    console.log(`no --target given — creating workspace at ${flags.target}`);
  }
  if (!flags.target || flags.target === true) fatal('--target <dir> or --title required (see --help)');
  if (!flags.title || flags.title === true) fatal('--title "<film title>" is required (see --help)');
  const pipeline = flags.pipeline && flags.pipeline !== true ? String(flags.pipeline) : 'generative';
  // A bare --authoring arrives as true and is refused by checkAuthoring, not read as the default.
  const authoring = flags.authoring == null || flags.authoring === false ? null
    : flags.authoring === true ? true : String(flags.authoring);
  try { checkPipeline(pipeline); checkAuthoring(pipeline, authoring); } catch (err) { fatal(err.message); }
  const target = path.resolve(String(flags.target));
  const title = String(flags.title);
  const prodDir = workspace ? target : path.join(target, 'production');

  const projectFile = path.join(prodDir, 'project.yaml');
  if (exists(projectFile) && !flags.force) {
    fatal(`${projectFile} already exists (use --force to overwrite)`);
  }

  for (const dir of workspaceDirs(pipeline)) {
    fs.mkdirSync(path.join(prodDir, dir), { recursive: true });
  }

  const templateCandidates = [
    path.join(ROOT, 'templates', 'project', 'project.yaml'),
    path.join(ROOT, 'templates', 'project.yaml'),
  ];
  const templateFile = templateCandidates.find(exists);
  const templateText = templateFile ? readText(templateFile) : null;
  writeFileEnsuring(projectFile, buildProjectYaml(title, templateText, { pipeline, authoring }));

  console.log(`create-project: production/ scaffolded at ${prodDir}`);
  console.log(`  project.yaml written for "${title}"${templateText ? ' (from templates/project.yaml)' : ' (minimal, no template found)'}`);
  console.log('Next steps:');
  console.log('  1. Drop your script into production/story/ (script.fountain or treatment.md).');
  console.log('  2. Run /script-analyze, then /story-bible and /character-bible in your harness.');
  console.log('  3. node scripts/doctor.js --target "' + target + '" to verify the setup.');
}

module.exports = { buildProjectYaml, workspaceDirs, PRODUCTION_DIRS, PIPELINE_3D_DIRS, slugifyId, slugifyDir };

if (require.main === module) main();
