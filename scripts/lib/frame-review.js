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

module.exports = { flagFrames, DEFAULT_THRESHOLDS };
