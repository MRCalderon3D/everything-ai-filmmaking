'use strict';
/** scripts/lib/conform.js: ffmpeg arguments for the master and delivery files. */

const assert = require('assert');
const { ffmpegConformArgs, gatherFrames } = require('../scripts/lib/conform');

const base = {
  framesPattern: 'seq/frame_%04d.png', fps: 24, audio: 'mix.wav', totalFrames: 480, startNumber: 1,
};
const has = (args, ...seq) => {
  for (let i = 0; i + seq.length <= args.length; i++) {
    if (seq.every((s, j) => args[i + j] === s)) return true;
  }
  return false;
};

const master = ffmpegConformArgs(Object.assign({ kind: 'master', out: 'film_master.mov' }, base));
assert.ok(has(master, '-framerate', '24'));
assert.ok(has(master, '-start_number', '1'));
assert.ok(has(master, '-c:v', 'prores_ks') && has(master, '-profile:v', '3'));
assert.ok(has(master, '-c:a', 'pcm_s24le'));
assert.ok(master.includes('-shortest'));
assert.strictEqual(master[master.length - 1], 'film_master.mov');

const delivery = ffmpegConformArgs(Object.assign({ kind: 'delivery', out: 'film.mp4', fadeOutFrames: 12 }, base));
assert.ok(has(delivery, '-c:v', 'libx264') && has(delivery, '-crf', '14') && has(delivery, '-preset', 'slow'));
assert.ok(has(delivery, '-pix_fmt', 'yuv420p'));
assert.ok(has(delivery, '-c:a', 'aac') && has(delivery, '-b:a', '320k'));
assert.ok(has(delivery, '-movflags', '+faststart'));
assert.ok(has(delivery, '-colorspace', 'bt709'));
const vf = delivery[delivery.indexOf('-vf') + 1];
assert.ok(vf.includes('fade=t=out:st=19.5:d=0.5'), vf);
assert.ok(!master.includes('-vf') || !master[master.indexOf('-vf') + 1].includes('fade'), 'no fade without fadeOutFrames');
assert.throws(() => ffmpegConformArgs(Object.assign({ kind: 'gif', out: 'x' }, base)), /kind must be master or delivery/);

// gather frames from several shot folders into one ordered list, by frame number
const listing = {
  'r/SH_001_002': ['RJ_SH_001_002_FINAL_0086.png', 'RJ_SH_001_002_FINAL_0085.png', 'RJ_SH_001_002_FINAL_timings.json'],
  'r/SH_001_001': ['RJ_SH_001_001_FINAL_0001.png', 'RJ_SH_001_001_FINAL_0002.png'],
};
const frames = gatherFrames(['r/SH_001_002', 'r/SH_001_001'], (d) => listing[d]);
assert.deepStrictEqual(frames.map((f) => f.frame), [1, 2, 85, 86]);
assert.throws(() => gatherFrames(['r/a', 'r/b'], (d) => (d === 'r/a' ? ['X_0001.png'] : ['Y_0001.png'])), /frame 1 appears twice/);

console.log('conform: OK');
