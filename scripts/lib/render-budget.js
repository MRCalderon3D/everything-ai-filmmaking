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
 * Shots to estimate: one per final job, its frame count from the final job and
 * its timings from that shot's benchmark job. A final shot with no benchmark
 * is an error, so no shot can render outside the estimate.
 * timingsFor(benchJob) -> number[] (seconds per benchmarked frame) or null.
 */
function budgetShots({ finalJobs, benchJobs, timingsFor }) {
  return finalJobs.map((fj) => {
    const id = fj.shot || fj.id;
    const bench = benchJobs.find((b) => (b.shot || b.id) === id);
    if (!bench) throw new Error(`no benchmark for shot ${id} (add a preset: benchmark job)`);
    const seconds = timingsFor(bench);
    if (!seconds) throw new Error(`no timings for ${bench.id}: run with --benchmark`);
    return { id, frames: fj.frame_end - fj.frame_start + 1, benchmarkSeconds: seconds };
  });
}

/**
 * May a final render start? budget: an estimateBudget() result (or null);
 * usedSeconds: final-render time already spent on this film; plannedSeconds:
 * estimate for just the frames about to render (default: the whole budget);
 * requiredShots: the shots this render covers, each of which must be in the budget.
 */
function checkRenderGate({ budget, usedSeconds = 0, capHours, plannedSeconds = null, requiredShots = [], force = false }) {
  if (force) return { ok: true, reason: 'forced' };
  if (!budget) return { ok: false, reason: 'no budget estimate: run `npm run render:budget -- --benchmark` first' };
  const known = new Set((budget.perShot || []).map((s) => s.id));
  const missing = requiredShots.filter((id) => !known.has(id));
  if (missing.length) {
    return { ok: false, reason: `no budget estimate for ${missing.join(', ')}: benchmark every final shot` };
  }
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

module.exports = { estimateBudget, budgetShots, checkRenderGate, fmt, mean, median };
