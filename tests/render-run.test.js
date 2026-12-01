'use strict';
/** scripts/lib/render-run.js: absolute output_dir (frames on another drive) resolves correctly. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readTimings } = require('../scripts/lib/render-run');

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-ws-'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-frames-'));
fs.writeFileSync(path.join(out, 'RJ_X_timings.json'), JSON.stringify({ frames: [{ frame: 1, seconds: 3.5 }] }));
const t = readTimings(ws, { id: 'RJ_X', output_dir: out });
assert.ok(t, 'absolute output_dir must be read as-is, not joined under the workspace');
assert.strictEqual(t.frames[0].seconds, 3.5);
fs.mkdirSync(path.join(ws, 'rel'));
fs.writeFileSync(path.join(ws, 'rel', 'RJ_Y_timings.json'), JSON.stringify({ frames: [] }));
assert.ok(readTimings(ws, { id: 'RJ_Y', output_dir: 'rel' }), 'relative output_dir resolves under the workspace');
console.log('render-run: OK');
