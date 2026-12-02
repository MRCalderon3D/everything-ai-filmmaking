'use strict';
/** scripts/doctor.js: the 3D toolchain section (Blender, BLENDER_PATH, ffmpeg, ffprobe). */

const assert = require('assert');
const { checkToolchain } = require('../scripts/doctor');

function fakeReport() {
  const lines = [];
  const add = (kind) => (msg) => lines.push(`${kind}: ${msg}`);
  return { lines, section: add('section'), pass: add('pass'), fail: add('fail'), warn: add('warn'), info: add('info'),
    check: (ok, msg) => lines.push(`${ok ? 'pass' : 'fail'}: ${msg}`) };
}

// everything present
let r = fakeReport();
checkToolchain(r, { findBlender: () => 'C:\Blender 5.3\blender.exe', which: () => true });
assert.ok(r.lines.includes('section: 3D toolchain'));
assert.ok(r.lines.some((l) => l.startsWith('pass: Blender') && l.includes('Blender 5.3')), r.lines.join('\n'));
assert.ok(r.lines.includes('pass: ffmpeg on PATH') && r.lines.includes('pass: ffprobe on PATH'), r.lines.join('\n'));

// a wrong BLENDER_PATH is a failure that names it
r = fakeReport();
checkToolchain(r, { findBlender: () => { throw new Error('BLENDER_PATH=Z:/x does not exist'); }, which: () => true });
assert.ok(r.lines.includes('fail: BLENDER_PATH=Z:/x does not exist'), r.lines.join('\n'));

// nothing installed: informative, not fatal (2D-only projects need neither)
r = fakeReport();
checkToolchain(r, { findBlender: () => null, which: () => false });
assert.ok(r.lines.some((l) => l.startsWith('info: Blender not found')), r.lines.join('\n'));
assert.ok(r.lines.some((l) => l.startsWith('info: ffmpeg not on PATH')), r.lines.join('\n'));
assert.ok(!r.lines.some((l) => l.startsWith('fail:')), 'missing 3D tools do not fail a 2D install');

console.log('doctor: OK');
