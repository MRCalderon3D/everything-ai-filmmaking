'use strict';
/**
 * Turn per-frame statistics (eaf_bpy.review.frame_stats) into review findings.
 * Flicker compares consecutive frames only, and never across a cut or inside
 * a declared lighting event (lightning, flashes, fades are intended changes).
 */

const DEFAULT_THRESHOLDS = {
  noise_sigma: 0.012,
  firefly_count: 0,
  clipped_frac: 0.002,
  banding_score: 0.35,
  flicker: 0.04,
};

const PER_FRAME = [
  ['noise_sigma', 'noise'],
  ['firefly_count', 'fireflies'],
  ['clipped_frac', 'clipping'],
  ['banding_score', 'banding'],
];

function inEvent(frame, events) {
  return (events || []).some((e) => frame >= e.frame_start && frame <= e.frame_end);
}

/**
 * stats: [{frame, mean_luma, noise_sigma, firefly_count, clipped_frac, banding_score}]
 * cuts: frames that start a new shot; events: [{frame_start, frame_end, kind}]
 * Returns [{frame, check, value, limit}] in frame order.
 */
function flagFrames(stats, { cuts = [], events = [], thresholds = DEFAULT_THRESHOLDS } = {}) {
  const t = Object.assign({}, DEFAULT_THRESHOLDS, thresholds);
  const sorted = stats.slice().sort((a, b) => a.frame - b.frame);
  const cutSet = new Set(cuts);
  const findings = [];
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const flashing = (events || []).some((e) => (e.kind === 'lightning' || e.kind === 'flash')
      && s.frame >= e.frame_start && s.frame <= e.frame_end);
    for (const [key, check] of PER_FRAME) {
      if (check === 'clipping' && flashing) continue; // an intended flash may blow out highlights
      if (typeof s[key] === 'number' && s[key] > t[key]) {
        findings.push({ frame: s.frame, check, value: s[key], limit: t[key] });
      }
    }
    const prev = sorted[i - 1];
    if (!prev || s.frame - prev.frame !== 1) continue;
    if (cutSet.has(s.frame)) continue;
    if (inEvent(s.frame, events) || inEvent(prev.frame, events)) continue;
    const delta = Math.abs(s.mean_luma - prev.mean_luma);
    if (delta > t.flicker) findings.push({ frame: s.frame, check: 'flicker', value: delta, limit: t.flicker });
  }
  return findings;
}

const path = require('path');

const FRAME_RE = /_(\d{4,})\.(png|exr)$/i;

/**
 * Rendered frames under root, recursively: [{ frame, path }] sorted by frame.
 * Dot-folders (scratch such as .conform-seq) are skipped. Two files on one
 * frame number (a preview next to a final) and an empty or missing folder
 * are errors, so the review never passes on the wrong frames or on none.
 * fsLike: { listDir(dir) -> names, isDir(path) -> bool }.
 */
function collectFrames(root, fsLike) {
  const seen = new Map();
  const walk = (dir) => {
    for (const name of fsLike.listDir(dir).slice().sort()) {
      const p = path.join(dir, name);
      if (fsLike.isDir(p)) {
        if (!name.startsWith('.')) walk(p);
        continue;
      }
      const m = FRAME_RE.exec(name);
      if (!m) continue;
      const frame = parseInt(m[1], 10);
      if (seen.has(frame)) throw new Error(`frame ${frame} appears twice: ${seen.get(frame)} and ${p}`);
      seen.set(frame, p);
    }
  };
  if (fsLike.isDir(root)) walk(root);
  if (!seen.size) throw new Error(`no frames found under ${root} (*_####.png or .exr)`);
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([frame, p]) => ({ frame, path: p }));
}

module.exports = { flagFrames, DEFAULT_THRESHOLDS, collectFrames };
