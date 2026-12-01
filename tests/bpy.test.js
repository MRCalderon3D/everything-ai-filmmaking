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
