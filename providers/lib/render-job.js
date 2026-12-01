'use strict';
/** Shared render-job checks for providers/render/*. Pure, no I/O. */

const path = require('path');
const { hashObject } = require('./common');

const PRESETS = ['preview', 'benchmark', 'final'];
const RENDER_DRIVER = path.join(__dirname, '..', 'render', 'blender', 'render_job.py');

/** Throw when a render job is internally inconsistent; return its frame list. */
function checkRenderJob(job) {
  const problems = [];
  if (!job || typeof job !== 'object') throw new Error('render job must be an object');
  if (!/^RJ_[A-Z0-9_]+$/.test(String(job.id || ''))) problems.push(`id "${job.id}" must match RJ_*`);
  if (!job.blend) problems.push('blend is required');
  if (!PRESETS.includes(job.preset)) problems.push(`preset must be one of ${PRESETS.join(', ')}`);
  if (!job.output_dir) problems.push('output_dir is required');
  const start = Number(job.frame_start);
  const end = Number(job.frame_end);
  if (!Number.isInteger(start) || !Number.isInteger(end)) problems.push('frame_start and frame_end must be integers');
  else if (end < start) problems.push(`frame_end ${end} is before frame_start ${start}`);
  const frames = Array.isArray(job.frames) && job.frames.length ? job.frames.map(Number) : null;
  if (frames) {
    const outside = frames.filter((f) => f < start || f > end);
    if (outside.length) problems.push(`frames outside ${start}-${end}: ${outside.join(', ')}`);
  }
  if (problems.length) throw new Error(`render job ${job.id || '(no id)'} invalid: ${problems.join('; ')}`);
  if (frames) return frames;
  const all = [];
  for (let f = start; f <= end; f++) all.push(f);
  return all;
}

/** Common request-spec skeleton for a render job. */
function renderSpec(providerId, job, args) {
  const frames = checkRenderJob(job);
  return {
    provider: providerId,
    kind: 'render',
    model: 'blender',
    endpoint: null,
    method: null,
    body: {
      args,
      blend: job.blend,
      frames,
      output_dir: job.output_dir,
      preset: job.preset,
      job,
    },
    meta: {
      shot_id: job.shot || null,
      asset_id: job.asset || null,
      render_job_id: job.id,
      render_job_hash: hashObject(job),
    },
  };
}

module.exports = { checkRenderJob, renderSpec, RENDER_DRIVER, PRESETS };
