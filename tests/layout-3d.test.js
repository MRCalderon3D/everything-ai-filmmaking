'use strict';
/** Locked 3D layout: shots tile the frame range; hook maps 3D/audio files to their schemas. */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const yaml = require('../scripts/lib/yaml');
const schemaLib = require('../scripts/lib/schema');
const { checkLayout } = require('../scripts/lib/layout');
const { schemaNameFor } = require('../hooks/lib');

const ROOT = path.resolve(__dirname, '..');
const load = (rel) => yaml.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const schema = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', `${name}.schema.json`), 'utf8'));

// templates validate and the layout template tiles cleanly
const layout = load('templates/layout-3d/layout-3d.yaml');
let r = schemaLib.validate(schema('layout-3d'), layout);
assert.ok(r.valid, JSON.stringify(r.errors));
assert.deepStrictEqual(checkLayout(layout), []);
r = schemaLib.validate(schema('asset-3d'), load('templates/asset-3d/asset-3d.yaml'));
assert.ok(r.valid, JSON.stringify(r.errors));

const base = { fps: 24, frame_start: 1, frame_end: 156, resolution: '1920x800', cuts: [85] };
const shot = (id, a, b) => ({ id, frame_start: a, frame_end: b, camera: `CAM_${id}`, lens_mm: 35 });

// overlap names both shots
let errs = checkLayout(Object.assign({}, base, { shots: [shot('SH_001_001', 1, 84), shot('SH_001_002', 80, 156)] }));
assert.ok(errs.some((e) => e.includes('SH_001_001') && e.includes('SH_001_002') && /overlap/.test(e)), errs.join('\n'));

// gap
errs = checkLayout(Object.assign({}, base, { shots: [shot('SH_001_001', 1, 80), shot('SH_001_002', 85, 156)] }));
assert.ok(errs.some((e) => /gap/.test(e) && e.includes('81')), errs.join('\n'));

// range coverage and cut agreement
errs = checkLayout(Object.assign({}, base, { shots: [shot('SH_001_001', 2, 84), shot('SH_001_002', 85, 150)] }));
assert.ok(errs.some((e) => /starts at 2/.test(e)) && errs.some((e) => /ends at 150/.test(e)), errs.join('\n'));
errs = checkLayout(Object.assign({}, base, { cuts: [90], shots: [shot('SH_001_001', 1, 84), shot('SH_001_002', 85, 156)] }));
assert.ok(errs.some((e) => /cuts/.test(e)), errs.join('\n'));

// sync points and events must sit inside the range
errs = checkLayout(Object.assign({}, base, {
  shots: [shot('SH_001_001', 1, 84), shot('SH_001_002', 85, 156)],
  sync_points: [{ frame: 200, label: 'late', kind: 'both' }],
}));
assert.ok(errs.some((e) => /late/.test(e)), errs.join('\n'));

// hook schema map
assert.strictEqual(schemaNameFor('3d/layout.yaml'), 'layout-3d');
assert.strictEqual(schemaNameFor('3d/assets/CHAR_WICK.yaml'), 'asset-3d');
assert.strictEqual(schemaNameFor('3d/render-jobs/RJ_SH_001_001_FINAL.yaml'), 'render-job');
assert.strictEqual(schemaNameFor('audio/score.yaml'), 'score');
assert.strictEqual(schemaNameFor('3d/build.yaml'), null);

console.log('layout-3d: OK');
