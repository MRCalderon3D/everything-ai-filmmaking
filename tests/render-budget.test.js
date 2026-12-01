'use strict';
/** scripts/lib/render-budget.js: estimate from benchmarks, and the final-render gate. */

const assert = require('assert');
const { estimateBudget, checkRenderGate } = require('../scripts/lib/render-budget');

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} != ${b}`);

const shots = [
  { id: 'SH_001_001', frames: 84, benchmarkSeconds: [10, 12, 11] },
  { id: 'SH_001_002', frames: 72, benchmarkSeconds: [20, 20, 26] },
];
const est = estimateBudget({ shots, capHours: 3 });
close(est.perShot[0].secPerFrame, 12.1, 'shot 1 sec/frame = max(mean 11, median 11) x 1.10');
close(est.perShot[1].secPerFrame, 24.2, 'shot 2 sec/frame = max(mean 22, median 20) x 1.10');
close(est.totalSeconds, 84 * 12.1 + 72 * 24.2, 'total');
close(est.totalSeconds, 2758.8, 'total seconds');
assert.strictEqual(est.capSeconds, 10800);
assert.strictEqual(est.withinCap, true);
close(est.headroomSeconds, 10800 - 2758.8, 'headroom');

const tight = estimateBudget({ shots, capHours: 0.5 });
assert.strictEqual(tight.withinCap, false);
assert.ok(tight.headroomSeconds < 0);

assert.throws(() => estimateBudget({ shots: [{ id: 'SH_001_003', frames: 10, benchmarkSeconds: [] }], capHours: 1 }),
  /no benchmark for shot SH_001_003/);

// --- final-render gate ------------------------------------------------------------
let gate = checkRenderGate({ budget: null, usedSeconds: 0, capHours: 3 });
assert.strictEqual(gate.ok, false);
assert.match(gate.reason, /render:budget/);

gate = checkRenderGate({ budget: tight, usedSeconds: 0, capHours: 0.5 });
assert.strictEqual(gate.ok, false, 'over-cap estimate blocks the final render');
assert.match(gate.reason, /over the cap/);
assert.strictEqual(checkRenderGate({ budget: tight, usedSeconds: 0, capHours: 0.5, force: true }).ok, true,
  '--force overrides');

// re-renders count: time already spent plus this estimate must fit the cap
gate = checkRenderGate({ budget: est, usedSeconds: 9000, capHours: 3 });
assert.strictEqual(gate.ok, false, 'cumulative render time over the cap blocks');
assert.match(gate.reason, /already used/);
// a partial re-render estimate (subset) is what counts against the remainder
gate = checkRenderGate({ budget: est, usedSeconds: 9000, capHours: 3, plannedSeconds: 1500 });
assert.strictEqual(gate.ok, true, 'a small re-render that fits the remainder passes');

console.log('render-budget: OK');
