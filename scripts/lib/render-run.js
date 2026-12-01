'use strict';
/**
 * Shared by render-budget.js and render-shots.js: load render jobs, run one
 * through the blender-headless provider, read its timings, and write the
 * generation record under generations/<shot-or-asset>/.
 */

const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');

function loadJobs(ws, { preset = null, shots = null } = {}) {
  const dir = path.join(ws, '3d', 'render-jobs');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .map((f) => yaml.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((j) => (!preset || j.preset === preset) && (!shots || shots.includes(j.shot)));
}

function loadProject(ws) {
  const file = path.join(ws, 'project.yaml');
  return fs.existsSync(file) ? yaml.parse(fs.readFileSync(file, 'utf8')) : {};
}

function readTimings(ws, job) {
  const file = path.resolve(ws, job.output_dir, `${job.id}_timings.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function nextRecordId(ws, scope) {
  const dir = path.join(ws, 'generations', scope);
  const taken = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(`GEN_${scope}_`)) : [];
  let n = 1;
  while (taken.some((f) => f.startsWith(`GEN_${scope}_${String(n).padStart(2, '0')}`))) n++;
  return `GEN_${scope}_${String(n).padStart(2, '0')}`;
}

/** Run one job live; returns { record, timings, seconds }. */
async function runJob(ws, job, { blenderPath, provider } = {}) {
  const prov = provider || require('../../providers/render/blender-headless');
  const spec = prov.compile(job, { blenderPath, workspace: ws });
  const scope = job.shot || job.asset || 'SH_000_000';
  spec.meta.record_id = nextRecordId(ws, scope);
  const record = await prov.generate(spec, {
    dryRun: false, blenderPath, workspace: ws, outDir: path.join(ws, '3d', 'logs'),
  });
  const outDir = path.join(ws, 'generations', scope);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${record.id}.yaml`), yaml.stringify(record));
  const timings = readTimings(ws, job);
  const seconds = timings ? timings.frames.reduce((a, f) => a + f.seconds, 0) : 0;
  return { record, timings, seconds };
}

module.exports = { loadJobs, loadProject, readTimings, runJob, nextRecordId };
