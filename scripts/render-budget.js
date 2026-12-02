#!/usr/bin/env node
'use strict';
/**
 * render-budget.js — estimate a 3D film's final-render time from benchmark
 * frames and compare it with the project's cap (project.yaml render.budget_hours).
 *
 * Benchmark jobs are 3d/render-jobs/*.yaml with preset: benchmark (a few
 * frames per shot, final settings). Writes 3d/reviews/budget.json.
 * Exit codes: 0 within cap, 2 over cap, 1 error.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const { findBlender } = require('./lib/blender');
const { estimateBudget, budgetShots, fmt } = require('./lib/render-budget');
const { loadJobs, loadProject, readTimings, runJob } = require('./lib/render-run');

const HELP = `
render-budget.js — benchmark and estimate the final render against the cap.

Usage:
  node scripts/render-budget.js --workspace <dir> [--benchmark] [--cap-hours N] [--safety 1.10]

Options:
  --benchmark      Render the benchmark jobs now (otherwise reuse their timings).
  --cap-hours N    Cap to check (default: project.yaml render.budget_hours).
  --safety F       Multiplier on measured sec/frame (default 1.10).
  --blender <p>    Blender binary (default: BLENDER_PATH or newest install).
`;

async function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const project = loadProject(ws);
  const capHours = Number(flags['cap-hours'] || (project.render && project.render.budget_hours) || 3);
  const jobs = loadJobs(ws, { preset: 'benchmark' });
  if (!jobs.length) fatal('no benchmark jobs in 3d/render-jobs/ (preset: benchmark)');

  if (flags.benchmark) {
    const blenderPath = flags.blender && flags.blender !== true ? String(flags.blender) : findBlender();
    if (!blenderPath) fatal('Blender not found: install Blender or set BLENDER_PATH');
    for (const job of jobs) {
      process.stdout.write(`benchmark ${job.id} ... `);
      const { record, seconds } = await runJob(ws, job, { blenderPath });
      console.log(record.status === 'succeeded' ? `${seconds.toFixed(1)} s` : `FAILED: ${record.response && record.response.error}`);
      if (record.status !== 'succeeded') process.exit(1);
    }
  }

  const finals = loadJobs(ws, { preset: 'final' });
  let shots;
  try {
    shots = budgetShots({
      finalJobs: finals.length ? finals : jobs,
      benchJobs: jobs,
      timingsFor: (job) => { const t = readTimings(ws, job); return t && t.frames.map((f) => f.seconds); },
    });
  } catch (err) { fatal(err.message); }
  const est = estimateBudget({ shots, capHours, safety: Number(flags.safety || 1.10) });
  console.log('\nshot          frames   s/frame   total');
  for (const s of est.perShot) {
    console.log(`${s.id.padEnd(13)} ${String(s.frames).padStart(6)} ${s.secPerFrame.toFixed(1).padStart(9)} ${fmt(s.seconds).padStart(9)}`);
  }
  console.log(`total ${fmt(est.totalSeconds)} of cap ${fmt(est.capSeconds)} — ${est.withinCap ? 'WITHIN CAP' : 'OVER CAP'}`);
  const out = path.join(ws, '3d', 'reviews', 'budget.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(Object.assign({ generated_at: new Date().toISOString(), capHours }, est), null, 2));
  process.exit(est.withinCap ? 0 : 2);
}

main().catch((err) => fatal(err.message));
