'use strict';
/**
 * Runs the Python tests in tests/bpy/ inside headless Blender. Skips (exit 0)
 * when no Blender binary is found, so CI without Blender stays green;
 * scripts/validate.js does not depend on Blender.
 */

const path = require('path');
const { spawnSync } = require('child_process');
const { findBlender, blenderArgs } = require('../scripts/lib/blender');

const ROOT = path.resolve(__dirname, '..');
const blender = findBlender();
if (!blender) {
  console.log('bpy tests: SKIPPED (Blender not found; set BLENDER_PATH to run them)');
  process.exit(0);
}

const args = blenderArgs({
  script: path.join(ROOT, 'tests', 'bpy', 'run_tests.py'),
  factoryStartup: true,
});
const res = spawnSync(blender, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const out = `${res.stdout || ''}${res.stderr || ''}`;
const lines = out.split(/\r?\n/).filter((l) => /^(PASS|FAIL|bpy tests:|Traceback|  File|\w*Error)/.test(l));
if (res.status !== 0) {
  console.error(lines.join('\n') || out.slice(-4000));
  console.error(`bpy tests: Blender exited ${res.status}`);
  process.exit(1);
}
console.log(lines.filter((l) => l.startsWith('bpy tests:')).join('\n') || 'bpy tests: OK');

// --- live provider render: blender-headless spawns Blender and records frames only ---
const fs = require('fs');
const os = require('os');
const assert = require('assert');

async function liveProvider() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-live-'));
  const blend = path.join(ws, 'scene.blend').replace(/\\/g, '/');
  const make = spawnSync(blender, ['-b', '--factory-startup', '--python-expr', [
    'import bpy',
    'bpy.ops.mesh.primitive_cube_add()',
    'bpy.ops.object.camera_add(location=(0,-6,0), rotation=(1.5708,0,0))',
    'bpy.context.scene.camera = bpy.context.active_object',
    `bpy.ops.wm.save_as_mainfile(filepath=${JSON.stringify(blend)})`,
  ].join('; ')], { encoding: 'utf8' });
  assert.strictEqual(make.status, 0, 'could not build the test scene');
  const provider = require('../providers/render/blender-headless');
  const job = {
    id: 'RJ_LIVE_TEST', shot: 'SH_001_001', blend: 'scene.blend', frame_start: 1, frame_end: 2,
    preset: 'preview', samples: 2, resolution: '48x20', format: 'png8', output_dir: 'out',
  };
  const spec = provider.compile(job, { blenderPath: blender, workspace: ws });
  const rec = await provider.generate(spec, { dryRun: false, blenderPath: blender, workspace: ws });
  assert.strictEqual(rec.status, 'succeeded', `live render failed: ${JSON.stringify(rec.response)}`);
  assert.strictEqual(rec.media_files.length, 2, `media_files must hold the 2 frames only: ${rec.media_files}`);
  assert.ok(rec.media_files.every((f) => /\.png$/.test(f)), 'media_files must be images');
  fs.rmSync(ws, { recursive: true, force: true });
  console.log('blender-headless live render: OK');
}
liveProvider().catch((err) => { console.error(err); process.exit(1); });
