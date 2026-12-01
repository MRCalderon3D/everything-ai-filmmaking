'use strict';
/** scripts/lib/frame-review.js: findings from per-frame stats, cut- and event-aware. */

const assert = require('assert');
const { flagFrames, DEFAULT_THRESHOLDS } = require('../scripts/lib/frame-review');

const clean = (frame, luma = 0.3) => ({
  frame, mean_luma: luma, noise_sigma: 0.004, firefly_count: 0, clipped_frac: 0, banding_score: 0.05,
});
const opts = (extra = {}) => Object.assign({ cuts: [], events: [], thresholds: DEFAULT_THRESHOLDS }, extra);

// clean frames: nothing to report
assert.deepStrictEqual(flagFrames([clean(1), clean(2), clean(3)], opts()), []);

// a 0.10 luma jump inside a shot is flicker...
let f = flagFrames([clean(10, 0.3), clean(11, 0.4)], opts());
assert.strictEqual(f.length, 1);
assert.strictEqual(f[0].check, 'flicker');
assert.strictEqual(f[0].frame, 11);

// ...but not across a cut (the cut frame is the first frame of the new shot)
assert.deepStrictEqual(flagFrames([clean(84, 0.3), clean(85, 0.4)], opts({ cuts: [85] })), []);

// ...and not inside a declared lighting event
assert.deepStrictEqual(flagFrames([clean(160, 0.3), clean(161, 0.6)],
  opts({ events: [{ frame_start: 160, frame_end: 166, kind: 'lightning' }] })), []);

// non-consecutive samples (review --every N) are not compared for flicker
assert.deepStrictEqual(flagFrames([clean(10, 0.3), clean(20, 0.6)], opts()), []);

// per-frame checks
f = flagFrames([Object.assign(clean(5), { firefly_count: 3 })], opts());
assert.deepStrictEqual(f.map((x) => x.check), ['fireflies']);
f = flagFrames([Object.assign(clean(5), { noise_sigma: 0.02, clipped_frac: 0.01, banding_score: 0.5 })], opts());
assert.deepStrictEqual(f.map((x) => x.check).sort(), ['banding', 'clipping', 'noise']);
assert.ok(f.every((x) => typeof x.value === 'number' && typeof x.limit === 'number'));

// an intended flash may blow out highlights: no clipping finding inside lightning/flash events...
const flash = { events: [{ frame_start: 159, frame_end: 166, kind: 'lightning' }] };
assert.deepStrictEqual(flagFrames([Object.assign(clean(160), { clipped_frac: 0.11 })], opts(flash)), []);
// ...but clipping outside the event, or inside a non-flash event (a fade), is still reported
assert.strictEqual(flagFrames([Object.assign(clean(170), { clipped_frac: 0.11 })], opts(flash))[0].check, 'clipping');
assert.strictEqual(flagFrames([Object.assign(clean(470), { clipped_frac: 0.11 })],
  opts({ events: [{ frame_start: 465, frame_end: 480, kind: 'fade' }] }))[0].check, 'clipping');

console.log('frame-review: OK');
