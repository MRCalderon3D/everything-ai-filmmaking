'use strict';
/** scripts/lib/blender.js: locate Blender and build its command line. */

const assert = require('assert');
const path = require('path');
const { findBlender, blenderArgs } = require('../scripts/lib/blender');

const PF = 'C:\\Program Files\\Blender Foundation';
function fakeFs(present, dirs) {
  return {
    exists: (p) => present.includes(p),
    listDir: (d) => (d === PF ? dirs : []),
  };
}
const exe = (v) => path.win32.join(PF, `Blender ${v}`, 'blender.exe');

// highest numeric version wins (5.10 > 5.9, 5.3 > 5.1)
let fs1 = fakeFs([exe('5.1'), exe('5.3')], ['Blender 5.1', 'Blender 5.3']);
assert.strictEqual(findBlender({ env: {}, platform: 'win32', ...fs1 }), exe('5.3'));
fs1 = fakeFs([exe('5.9'), exe('5.10')], ['Blender 5.9', 'Blender 5.10']);
assert.strictEqual(findBlender({ env: {}, platform: 'win32', ...fs1 }), exe('5.10'));

// a folder without blender.exe is skipped
fs1 = fakeFs([exe('5.1')], ['Blender 5.1', 'Blender 5.3']);
assert.strictEqual(findBlender({ env: {}, platform: 'win32', ...fs1 }), exe('5.1'));

// BLENDER_PATH wins when it exists; a BLENDER_PATH that does not exist is an error
// (silently falling back to another install would make renders irreproducible)
fs1 = fakeFs(['D:\\tools\\blender.exe', exe('5.3')], ['Blender 5.3']);
assert.strictEqual(findBlender({ env: { BLENDER_PATH: 'D:\\tools\\blender.exe' }, platform: 'win32', ...fs1 }),
  'D:\\tools\\blender.exe');
assert.throws(() => findBlender({ env: { BLENDER_PATH: 'D:\\gone\\blender.exe' }, platform: 'win32', ...fs1 }),
  /BLENDER_PATH=D:\\gone\\blender\.exe does not exist/);

// nothing installed
assert.strictEqual(findBlender({ env: {}, platform: 'win32', ...fakeFs([], []) }), null);

// argument order: -b, blend, --factory-startup, --python-exit-code 1, --python <script>, --, args
assert.deepStrictEqual(
  blenderArgs({ blend: 'a.blend', script: 's.py', scriptArgs: ['--x', '1'], factoryStartup: true }),
  ['-b', 'a.blend', '--factory-startup', '--python-exit-code', '1', '--python', 's.py', '--', '--x', '1']);
assert.deepStrictEqual(blenderArgs({ script: 's.py' }),
  ['-b', '--python-exit-code', '1', '--python', 's.py']);
assert.deepStrictEqual(blenderArgs({ script: 's.py', background: false, pythonExitOnError: false }),
  ['--python', 's.py']);

console.log('blender-lib: OK');
