#!/usr/bin/env node
'use strict';
/**
 * render-shots.js — run a 3D film's final render jobs, gated by the budget.
 *
 * Refuses to start unless 3d/reviews/budget.json exists and the estimate fits
 * the cap together with the final-render time already spent (3d/reviews/
 * render-log.json; re-renders count). --force overrides. Every job writes a
 * generation record and appends its measured time to the render log.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const { findBlender } = require('./lib/blender');
const { checkRenderGate, fmt } = require('./lib/render-budget');
const { loadJobs, loadProject, runJob } = require('./lib/render-run');

const HELP = `
render-shots.js — final render with the budget gate.

Usage:
  node scripts/render-shots.js --workspace <dir> [--shot SH_001_002[,SH_…]] [--force] [--dry-run]

Options:
  --shot <ids>   Render only these shots (re-renders after review).
  --force        Start even when the budget gate says no.
  --dry-run      Show the gate decision and the jobs; render nothing.
  --blender <p>  Blender binary (default: BLENDER_PATH or newest install).
`;

function readJson(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
}

async function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const project = loadProject(ws);
  const capHours = Number((project.render && project.render.budget_hours) || 3);
  const shots = flags.shot && flags.shot !== true ? String(flags.shot).split(',') : null;
  const jobs = loadJobs(ws, { preset: 'final', shots });
  if (!jobs.length) fatal('no final jobs match (3d/render-jobs/*.yaml with preset: final)');

  const reviews = path.join(ws, '3d', 'reviews');
  const budget = readJson(path.join(reviews, 'budget.json'), null);
  const logFile = path.join(reviews, 'render-log.json');
  const log = readJson(logFile, { entries: [] });
  const usedSeconds = log.entries.reduce((a, e) => a + e.seconds, 0);
  const plannedSeconds = budget && shots
    ? budget.perShot.filter((s) => shots.includes(s.id)).reduce((a, s) => a + s.seconds, 0)
    : null;
  const requiredShots = [...new Set(jobs.map((j) => j.shot || j.id))];
  const gate = checkRenderGate({ budget, usedSeconds, capHours, plannedSeconds, requiredShots, force: Boolean(flags.force) });
  console.log(`budget gate: ${gate.ok ? 'OK' : 'BLOCKED'} — ${gate.reason}`);
  console.log(`jobs: ${jobs.map((j) => j.id).join(', ')}`);
  if (!gate.ok) process.exit(2);
  if (flags['dry-run']) return;

  const blenderPath = flags.blender && flags.blender !== true ? String(flags.blender) : findBlender();
  if (!blenderPath) fatal('Blender not found: install Blender or set BLENDER_PATH');
  for (const job of jobs) {
    process.stdout.write(`render ${job.id} (${job.frame_end - job.frame_start + 1} frames) ... `);
    const { record, seconds } = await runJob(ws, job, { blenderPath });
    log.entries.push({ job: job.id, shot: job.shot || null, seconds, status: record.status, at: new Date().toISOString() });
    fs.mkdirSync(reviews, { recursive: true });
    fs.writeFileSync(logFile, JSON.stringify(log, null, 2));
    const total = log.entries.reduce((a, e) => a + e.seconds, 0);
    console.log(`${record.status} in ${fmt(seconds)} (film total ${fmt(total)} of ${fmt(capHours * 3600)})`);
    if (record.status !== 'succeeded') process.exit(1);
  }
}

main().catch((err) => fatal(err.message));
