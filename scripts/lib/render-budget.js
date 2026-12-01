'use strict';
/**
 * Render budget: extrapolate a film's final-render time from benchmark frames,
 * and gate the final render against the project's cap (re-renders included).
 */

function mean(xs) {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function median(xs) {
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * shots: [{ id, frames, benchmarkSeconds: number[] }]
 * secPerFrame = max(mean, median) x safety (default 1.10).
 */
function estimateBudget({ shots, capHours, safety = 1.10 }) {
  const perShot = shots.map((s) => {
    if (!s.benchmarkSeconds || !s.benchmarkSeconds.length) throw new Error(`no benchmark for shot ${s.id}`);
    const secPerFrame = Math.max(mean(s.benchmarkSeconds), median(s.benchmarkSeconds)) * safety;
    return { id: s.id, frames: s.frames, secPerFrame, seconds: secPerFrame * s.frames };
  });
  const totalSeconds = perShot.reduce((a, s) => a + s.seconds, 0);
  const capSeconds = capHours * 3600;
  return {
    perShot,
    totalSeconds,
    capSeconds,
    withinCap: totalSeconds <= capSeconds,
    headroomSeconds: capSeconds - totalSeconds,
  };
}

/**
 * May a final render start? budget: an estimateBudget() result (or null);
 * usedSeconds: final-render time already spent on this film; plannedSeconds:
 * estimate for just the frames about to render (default: the whole budget).
 */
function checkRenderGate({ budget, usedSeconds = 0, capHours, plannedSeconds = null, force = false }) {
  if (force) return { ok: true, reason: 'forced' };
  if (!budget) return { ok: false, reason: 'no budget estimate: run `npm run render:budget -- --benchmark` first' };
  const capSeconds = capHours * 3600;
  const planned = plannedSeconds == null ? budget.totalSeconds : plannedSeconds;
  if (plannedSeconds == null && !budget.withinCap) {
    return { ok: false, reason: `estimate ${fmt(budget.totalSeconds)} is over the cap ${fmt(capSeconds)}` };
  }
  if (usedSeconds + planned > capSeconds) {
    return {
      ok: false,
      reason: `already used ${fmt(usedSeconds)} of ${fmt(capSeconds)}; this render needs ${fmt(planned)}`,
    };
  }
  return { ok: true, reason: `fits: ${fmt(usedSeconds + planned)} of ${fmt(capSeconds)}` };
}

function fmt(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m${String(s % 60).padStart(2, '0')}s`;
}

module.exports = { estimateBudget, checkRenderGate, fmt, mean, median };
