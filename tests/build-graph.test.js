'use strict';
/** scripts/lib/build-graph.js: ordering, hashing, staleness, and the build loop. */

const assert = require('assert');
const { orderSteps, computeHashes, staleSteps, runBuild } = require('../scripts/lib/build-graph');
const { blenderArgs } = require('../scripts/lib/blender');

// --- ordering ---------------------------------------------------------------
const diamond = [
  { name: 'd', script: 'd.py', deps: ['b', 'c'] },
  { name: 'b', script: 'b.py', deps: ['a'] },
  { name: 'a', script: 'a.py' },
  { name: 'c', script: 'c.py', deps: ['a'] },
];
assert.deepStrictEqual(orderSteps(diamond).map((s) => s.name), ['a', 'b', 'c', 'd']);
assert.throws(() => orderSteps([{ name: 'x', script: 'x.py', deps: ['q'] }]), /unknown dep "q" in step "x"/);
assert.throws(() => orderSteps([
  { name: 'x', script: 'x.py', deps: ['y'] },
  { name: 'y', script: 'y.py', deps: ['x'] },
]), /dependency cycle: x -> y -> x/);

// --- an input produced by an upstream step is fine before that step has run -------
{
  const clean = [
    { name: 'char_hero', script: 's/hero.py', outputs: ['b/hero.blend'] },
    { name: 'assemble', script: 's/asm.py', inputs: ['b/hero.blend'], deps: ['char_hero'], outputs: ['b/scene.blend'] },
  ];
  const onDisk = { 's/hero.py': 'h', 's/asm.py': 'a' };
  const rf = (p) => { if (!(p in onDisk)) throw new Error(`ENOENT ${p}`); return Buffer.from(onDisk[p]); };
  const before = computeHashes(orderSteps(clean), rf);
  onDisk['b/hero.blend'] = 'BLEND';
  const after = computeHashes(orderSteps(clean), rf);
  assert.notStrictEqual(before.assemble, after.assemble, 'the input hash changes once the upstream step writes it');
}

// --- staleness ----------------------------------------------------------------
const steps = [
  { name: 'set_attic', script: 's/set.py', outputs: ['b/set.blend'] },
  { name: 'char_wick', script: 's/wick.py', outputs: ['b/wick.blend'] },
  { name: 'rig_wick', script: 's/rig.py', blend_in: 'b/wick.blend', deps: ['char_wick'], outputs: ['b/wick_rig.blend'] },
  { name: 'shot_002', script: 's/shot2.py', deps: ['rig_wick', 'set_attic'], args: { shot: 'SH_001_002' }, outputs: ['b/sh2.blend'] },
];
const files = {
  's/set.py': 'set v1', 's/wick.py': 'wick v1', 's/rig.py': 'rig v1', 's/shot2.py': 'shot v1', 'b/wick.blend': 'BLEND1',
};
const readFile = (p) => {
  if (!(p in files)) throw new Error(`no file ${p}`);
  return Buffer.from(files[p]);
};
const ordered = orderSteps(steps);
const hashes = computeHashes(ordered, readFile);
const allExist = () => true;
assert.deepStrictEqual(staleSteps(ordered, Object.assign({}, hashes), hashes, allExist), [], 'fresh state: nothing stale');
assert.deepStrictEqual(staleSteps(ordered, {}, hashes, allExist), ['set_attic', 'char_wick', 'rig_wick', 'shot_002']);

// args are part of the hash
const argsChanged = computeHashes(orderSteps(steps.map((s) => (s.name === 'shot_002'
  ? Object.assign({}, s, { args: { shot: 'SH_001_003' } }) : s))), readFile);
assert.notStrictEqual(argsChanged.shot_002, hashes.shot_002);

// editing the character script makes it and everything downstream stale, not the set
const state = Object.assign({}, hashes);
files['s/wick.py'] = 'wick v2';
const hashes2 = computeHashes(ordered, readFile);
assert.deepStrictEqual(staleSteps(ordered, state, hashes2, allExist), ['char_wick', 'rig_wick', 'shot_002']);
files['s/wick.py'] = 'wick v1';

// a missing output marks only that step and its dependents
const missingRig = (p) => p !== 'b/wick_rig.blend';
assert.deepStrictEqual(staleSteps(ordered, state, hashes, missingRig), ['rig_wick', 'shot_002']);

// declared inputs (e.g. 3d/layout.yaml) are part of the hash
const withInput = [{ name: 'lay', script: 's/set.py', inputs: ['3d/layout.yaml'] }];
files['3d/layout.yaml'] = 'frame_end: 480';
const h1 = computeHashes(orderSteps(withInput), readFile).lay;
files['3d/layout.yaml'] = 'frame_end: 481';
assert.notStrictEqual(computeHashes(orderSteps(withInput), readFile).lay, h1, 'editing a declared input changes the hash');

// YAML specs under 3d/ are mirrored as JSON for bpy scripts (Blender's Python has no YAML parser)
const { jsonMirrorPath } = require('../scripts/lib/build-graph');
assert.strictEqual(jsonMirrorPath('3d/layout.yaml'), '3d/.json/layout.json');
assert.strictEqual(jsonMirrorPath('3d/assets/CHAR_WICK.yaml'), '3d/.json/assets/CHAR_WICK.json');

// a first build plans steps whose blend_in an upstream step has not produced yet
const fresh = [
  { name: 'make', script: 's/set.py', outputs: ['b/new.blend'] },
  { name: 'use', script: 's/rig.py', blend_in: 'b/new.blend', deps: ['make'] },
];
const firstHashes = computeHashes(orderSteps(fresh), readFile); // b/new.blend does not exist: must not throw
assert.deepStrictEqual(staleSteps(orderSteps(fresh), {}, firstHashes, () => false), ['make', 'use']);

// --- python paths reach Blender before the script ----------------------------
const args = blenderArgs({ script: 's.py', pythonPaths: ['C:/lib'] });
const exprAt = args.indexOf('--python-expr');
assert.ok(exprAt > -1 && exprAt < args.indexOf('--python'), 'python-expr must precede --python');
assert.ok(args[exprAt + 1].includes('C:/lib'));

// --- the build loop -----------------------------------------------------------
async function loop() {
  const calls = [];
  const fakeRunner = async (argv, opts) => { calls.push({ argv, opts }); return { code: 0, durationMs: 5, tail: [] }; };
  const dry = await runBuild({ steps, state: {}, readFile, exists: allExist, dryRun: true, runner: fakeRunner, workspace: '/ws', blenderPath: 'B' });
  assert.strictEqual(calls.length, 0, 'dry run spawns nothing');
  assert.deepStrictEqual(dry.planned, ['set_attic', 'char_wick', 'rig_wick', 'shot_002']);

  const saved = [];
  const live = await runBuild({
    steps, state: {}, readFile, exists: allExist, runner: fakeRunner, workspace: '/ws', blenderPath: 'B',
    saveState: (s) => saved.push(Object.assign({}, s)), only: 'rig_wick',
  });
  assert.deepStrictEqual(live.ran, ['char_wick', 'rig_wick'], '--step runs the step and its stale upstream only');
  assert.strictEqual(saved.length, 2, 'state saved after each success');

  calls.length = 0;
  let n = 0;
  const failing = async () => { n++; return { code: n === 2 ? 1 : 0, durationMs: 1, tail: ['boom'] }; };
  const failed = await runBuild({ steps, state: {}, readFile, exists: allExist, runner: failing, workspace: '/ws', blenderPath: 'B' });
  assert.strictEqual(failed.failed, 'char_wick');
  assert.deepStrictEqual(failed.ran, ['set_attic'], 'stops at the first failure');

  // the saved hash of a downstream step reflects its blend_in as it exists after upstream ran
  const disk = Object.assign({}, files);
  const rf = (p) => { if (!(p in disk)) throw Object.assign(new Error(`ENOENT ${p}`), { code: 'ENOENT' }); return Buffer.from(disk[p]); };
  const producing = async (argv) => { if (argv.some((a) => String(a).endsWith('set.py'))) disk['b/new.blend'] = 'NEW'; return { code: 0, tail: [] }; };
  const built = await runBuild({ steps: fresh, state: {}, readFile: rf, exists: (p) => p in disk, runner: producing, workspace: '/ws', blenderPath: 'B' });
  const again = computeHashes(orderSteps(fresh), rf);
  assert.deepStrictEqual(staleSteps(orderSteps(fresh), built.state, again, (p) => p in disk), [], 'second run is up to date');

  // every step runs with --factory-startup, also those that open a blend (no user add-ons in builds)
  const seen = [];
  await runBuild({ steps, state: {}, readFile, exists: allExist, runner: async (argv) => { seen.push(argv); return { code: 0, tail: [] }; }, workspace: '/ws', blenderPath: 'B', only: 'rig_wick' });
  assert.ok(seen.length && seen.every((argv) => argv.includes('--factory-startup')), 'all build steps use --factory-startup');

  const forced = await runBuild({ steps, state: Object.assign({}, hashes), readFile, exists: allExist, runner: fakeRunner, workspace: '/ws', blenderPath: 'B', force: true, only: 'set_attic' });
  assert.deepStrictEqual(forced.ran, ['set_attic'], '--force reruns a fresh step');
  console.log('build-graph: OK');
}
loop().catch((err) => { console.error(err); process.exit(1); });
