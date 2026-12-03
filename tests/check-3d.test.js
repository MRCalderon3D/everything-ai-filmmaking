'use strict';
/** check-3d: spec resolution, frame lists, report summaries, and the checks-3d schema. */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const schemaLib = require('../scripts/lib/schema');
const yaml = require('../scripts/lib/yaml');
const { resolveSpec, frameList, summarize } = require('../scripts/lib/checks-3d');

const ROOT = path.resolve(__dirname, '..');
const contacts = [{ a: 'A', b: 'B' }];

// frame range: override, then spec, then layout
const layout = { frame_start: 1, frame_end: 480 };
assert.deepStrictEqual(resolveSpec({ blend: 'x.blend', contacts }, { layout }).frames, [1, 480]);
assert.deepStrictEqual(resolveSpec({ blend: 'x.blend', frames: [10, 20], contacts }, { layout }).frames, [10, 20]);
assert.deepStrictEqual(
  resolveSpec({ blend: 'x.blend', frames: [10, 20], contacts }, { layout, frames: [5, 6] }).frames, [5, 6]);
assert.throws(() => resolveSpec({ blend: 'x.blend', contacts }, {}), /no frame range/);
assert.throws(() => resolveSpec({ blend: 'x.blend', frames: [20, 10], contacts }, {}), /frame range/);

// blend: override wins; missing is an error
assert.strictEqual(resolveSpec({ blend: 'a.blend', contacts }, { layout, blend: 'b.blend' }).blend, 'b.blend');
assert.throws(() => resolveSpec({ contacts }, { layout }), /no \.blend/);

// at least one check
assert.throws(() => resolveSpec({ blend: 'x.blend' }, { layout }), /no checks/);
const r = resolveSpec({ blend: 'x.blend', feet: [{ point: { object: 'F' } }] }, { layout });
assert.deepStrictEqual(r.contacts, []);
assert.strictEqual(r.every, 1);

// the spec is checked against the schema before Blender starts
assert.throws(() => resolveSpec({ blend: 'x.blend', limbs: [{ from: { object: 'A' }, to: { object: 'B' } }] }, { layout }),
  /max_length_m/);
assert.throws(() => resolveSpec({ blend: 'x.blend', contacts: [{ a: 'A' }] }, { layout }), /checks.yaml.*required property "b"/);

// frame lists always end on the last frame
assert.deepStrictEqual(frameList([1, 10], 4), [1, 5, 9, 10]);
assert.deepStrictEqual(frameList([3, 5], 1), [3, 4, 5]);

// summaries
const clean = summarize({ frames: [1, 10], contacts: [{ a: 'A', b: 'B', closest_mm: 3.2, closest_frame: 7, hits: [] }],
  feet: [{ point: 'F', max_slide_mm: 0.1, frame: 4, limit_mm: 0.5 }], limbs: [], failures: [] });
assert.strictEqual(clean.ok, true);
assert.ok(clean.lines.some((l) => /A \/ B: closest 3\.2 mm at frame 7/.test(l)), clean.lines.join('\n'));
const bad = summarize({ frames: [1, 10], contacts: [], feet: [], limbs: [],
  failures: [{ check: 'foot_slide', what: 'F', detail: '2.50 mm at frame 3 (limit 0.5 mm)' }] });
assert.strictEqual(bad.ok, false);
assert.ok(bad.lines.some((l) => /FAIL foot_slide F: 2\.50 mm/.test(l)), bad.lines.join('\n'));

// the template validates against the schema; a bad point does not
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'checks-3d.schema.json'), 'utf8'));
const tpl = yaml.parse(fs.readFileSync(path.join(ROOT, 'templates', 'checks-3d', 'checks-3d.yaml'), 'utf8'));
const v = schemaLib.validate(schema, tpl);
assert.ok(v.valid, JSON.stringify(v.errors));
assert.ok(!schemaLib.validate(schema, { feet: [{ point: { bone: 'foot.L' } }] }).valid, 'a point needs an object');

// --spec and --out may be absolute paths outside the workspace (resolved, not joined onto it)
{
  const os = require('os');
  const { spawnSync } = require('child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-c3d-'));
  const ws = path.join(tmp, 'ws');
  fs.mkdirSync(ws);
  const spec = path.join(tmp, 'elsewhere.yaml');
  fs.writeFileSync(spec, ['blend: x.blend', 'feet: [{ point: {} }]', ''].join('\n'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check-3d.js'), '--workspace', ws, '--spec', spec],
    { encoding: 'utf8' });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /does not match checks-3d.schema.json/, r.stderr);
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('check-3d: OK');
