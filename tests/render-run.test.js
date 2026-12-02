'use strict';
/** scripts/lib/render-run.js: absolute output_dir (frames on another drive) resolves correctly. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readTimings, resolveJob } = require('../scripts/lib/render-run');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-ws-'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-frames-'));
fs.writeFileSync(path.join(out, 'RJ_X_timings.json'), JSON.stringify({ frames: [{ frame: 1, seconds: 3.5 }] }));
const t = readTimings(ws, { id: 'RJ_X', output_dir: out });
assert.ok(t, 'absolute output_dir must be read as-is, not joined under the workspace');
assert.strictEqual(t.frames[0].seconds, 3.5);
fs.mkdirSync(path.join(ws, 'rel'));
fs.writeFileSync(path.join(ws, 'rel', 'RJ_Y_timings.json'), JSON.stringify({ frames: [] }));
assert.ok(readTimings(ws, { id: 'RJ_Y', output_dir: 'rel' }), 'relative output_dir resolves under the workspace');
// --- project.render feeds every job: samples per preset, resolution, device ---------
const project = { resolution: '1920x800', render: { engine: 'cycles', device: 'cuda', budget_hours: 3, preview_samples: 32, final_samples: 256 } };
let r = resolveJob({ id: 'RJ_A', preset: 'final' }, project);
assert.strictEqual(r.job.samples, 256, 'final takes final_samples');
assert.strictEqual(r.job.resolution, '1920x800', 'resolution defaults to the project');
assert.strictEqual(r.device, 'CUDA', 'device comes from project.render.device');
assert.strictEqual(resolveJob({ id: 'RJ_B', preset: 'preview' }, project).job.samples, 32, 'preview takes preview_samples');
assert.strictEqual(resolveJob({ id: 'RJ_C', preset: 'benchmark' }, project).job.samples, 256, 'benchmark matches final');
r = resolveJob({ id: 'RJ_D', preset: 'final', samples: 96, resolution: '960x400' }, project);
assert.deepStrictEqual([r.job.samples, r.job.resolution], [96, '960x400'], 'the job overrides the project');
assert.strictEqual(resolveJob({ id: 'RJ_E', preset: 'final' }, {}).device, 'OPTIX', 'no render block: OptiX');
assert.throws(() => resolveJob({ id: 'RJ_F', preset: 'final' }, { render: { engine: 'eevee' } }), /Cycles only/);

console.log('render-run: OK');
