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

  const forced = await runBuild({ steps, state: Object.assign({}, hashes), readFile, exists: allExist, runner: fakeRunner, workspace: '/ws', blenderPath: 'B', force: true, only: 'set_attic' });
  assert.deepStrictEqual(forced.ran, ['set_attic'], '--force reruns a fresh step');
  console.log('build-graph: OK');
}
loop().catch((err) => { console.error(err); process.exit(1); });
