'use strict';
/** create-project.js: pipeline-aware project.yaml and workspace directories. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const yaml = require('../scripts/lib/yaml');
const schemaLib = require('../scripts/lib/schema');
const { buildProjectYaml, workspaceDirs } = require('../scripts/create-project');

const ROOT = path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(ROOT, 'templates', 'project', 'project.yaml'), 'utf8');
const projectSchema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'project.schema.json'), 'utf8'));

// generative stays the default and keeps the template's comments
const gen = yaml.parse(buildProjectYaml('Plain Film', template));
assert.strictEqual(gen.pipeline || 'generative', 'generative');
assert.strictEqual(gen.render, undefined, 'generative projects carry no render block');

// 3d adds pipeline, render defaults, and the render provider
const text3d = buildProjectYaml('Wick', template, { pipeline: '3d' });
const p3d = yaml.parse(text3d);
assert.strictEqual(p3d.pipeline, '3d');
assert.deepStrictEqual(p3d.render, {
  engine: 'cycles', device: 'optix', budget_hours: 3, preview_samples: 32, final_samples: 256,
});
assert.strictEqual(p3d.default_providers.render, 'blender-headless');
assert.ok(text3d.includes('#'), 'template comments survive');
const v = schemaLib.validate(projectSchema, p3d);
assert.ok(v.valid, `3d project.yaml must validate: ${JSON.stringify(v.errors)}`);

assert.throws(() => buildProjectYaml('X', template, { pipeline: 'vr' }), /pipeline must be generative or 3d/);

// authoring mode: scripted is the default; live previews through blender-mcp
assert.strictEqual(p3d.authoring_3d, 'scripted', '3d projects default to scripted authoring');
const live = yaml.parse(buildProjectYaml('Quack', template, { pipeline: '3d', authoring: 'live' }));
assert.strictEqual(live.authoring_3d, 'live');
assert.strictEqual(live.default_providers.render, 'blender-mcp');
assert.ok(schemaLib.validate(projectSchema, live).valid, 'live project.yaml must validate');
assert.strictEqual(gen.authoring_3d, undefined, 'generative projects carry no authoring_3d');
assert.throws(() => buildProjectYaml('X', template, { authoring: 'live' }), /--authoring needs pipeline 3d/);
assert.throws(() => buildProjectYaml('X', template, { pipeline: '3d', authoring: 'gui' }),
  /authoring must be scripted or live/);
// a bare --authoring (no value) is an error, not a silent default
assert.throws(() => buildProjectYaml('X', template, { pipeline: '3d', authoring: true }),
  /--authoring needs a value: scripted or live/);

// directory sets
assert.ok(!workspaceDirs('generative').includes('3d'));
for (const d of ['3d/scripts', '3d/blend', '3d/assets', '3d/render-jobs', '3d/reviews', 'audio/stems', 'audio/sfx']) {
  assert.ok(workspaceDirs('3d').includes(d), `3d workspace needs ${d}`);
}

// --workspace writes straight into the given root (parallel production-<slug>/ workspaces)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-cp-'));
const ws = path.join(tmp, 'production-wick');
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'create-project.js'),
  '--title', 'Wick', '--workspace', ws, '--pipeline', '3d'], { stdio: 'pipe' });
assert.ok(fs.existsSync(path.join(ws, 'project.yaml')), 'project.yaml at the workspace root');
assert.ok(fs.existsSync(path.join(ws, '3d', 'scripts')), '3d dirs created');
assert.ok(!fs.existsSync(path.join(ws, 'production')), 'no nested production/ with --workspace');
let bare = null;
try {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'create-project.js'),
    '--title', 'Bare', '--workspace', path.join(tmp, 'production-bare'), '--pipeline', '3d', '--authoring'], { stdio: 'pipe' });
} catch (e) { bare = e; }
assert.ok(bare && /--authoring needs a value/.test(String(bare.stderr)), 'CLI rejects a bare --authoring');
assert.ok(!fs.existsSync(path.join(tmp, 'production-bare', 'project.yaml')), 'nothing written on a bare --authoring');
fs.rmSync(tmp, { recursive: true, force: true });

console.log('create-project: OK');
