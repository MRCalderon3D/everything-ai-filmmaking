'use strict';
/**
 * Blender headless render provider.
 * compile(): render job -> Blender command line (pure).
 * generate(): dry-run by default (writes nothing, spawns nothing); live mode
 * runs `blender -b <blend> --python render_job.py -- --job <json>` and
 * records the frames it wrote. No API key: the only requirement is a Blender
 * binary (BLENDER_PATH or a standard install location).
 */

const fs = require('fs');
const path = require('path');
const { makeRecord, markSucceeded, markFailed } = require('../lib/common');
const { renderSpec, RENDER_DRIVER } = require('../lib/render-job');
const { findBlender, blenderArgs, runBlender } = require('../../scripts/lib/blender');

const provider = {
  id: 'blender-headless',
  kind: 'render',
  label: 'Blender (headless, background CLI)',
  env: [],
  capabilities: {
    engines: ['cycles'],
    devices: ['optix', 'cuda', 'cpu'],
    live: true,
  },

  /** render job -> request spec. Pure: no I/O. */
  compile(job, options = {}) {
    // --factory-startup: ignore the user's add-ons and preferences so renders
    // are reproducible and a user add-on (e.g. an MCP server) never starts here.
    const args = blenderArgs({
      blend: job.blend,
      factoryStartup: true,
      script: RENDER_DRIVER,
      scriptArgs: ['--job', JSON.stringify(job), '--workspace', options.workspace || '.',
        '--device', String(options.device || 'optix').toUpperCase()],
    });
    const spec = renderSpec(provider.id, job, args);
    spec.body.blender_path = options.blenderPath || null;
    return spec;
  },

  /** Dry-run by default. Live: run Blender and collect the frames. */
  async generate(requestSpec, { dryRun = true, outDir, blenderPath, runner = runBlender, workspace } = {}) {
    const record = makeRecord(requestSpec, {
      render_job: requestSpec.meta.render_job_id,
      notes: 'blender-headless: frames are rendered locally; cost is machine time, not money.',
    });
    if (dryRun) return record;
    const exe = blenderPath || requestSpec.body.blender_path || findBlender();
    if (!exe || !fs.existsSync(exe)) {
      throw new Error(`Blender not found${exe ? ` at ${exe}` : ''}: install Blender or set BLENDER_PATH`);
    }
    const logFile = outDir ? path.join(outDir, `${requestSpec.meta.render_job_id}.log`) : null;
    try {
      const result = await runner(requestSpec.body.args, { blenderPath: exe, logFile, cwd: workspace || process.cwd() });
      if (result.code !== 0) {
        return markFailed(record, new Error(`Blender exited ${result.code}: ${(result.tail || []).slice(-5).join(' | ')}`));
      }
      const dir = path.resolve(workspace || process.cwd(), requestSpec.body.output_dir);
      const prefix = `${requestSpec.meta.render_job_id}_`;
      const frames = fs.existsSync(dir)
        ? fs.readdirSync(dir)
          .filter((f) => f.startsWith(prefix) && /\.(png|exr)$/i.test(f))
          .sort().map((f) => path.join(dir, f))
        : [];
      record.response = { summary: `rendered ${frames.length} frame(s) in ${(result.durationMs / 1000).toFixed(1)} s` };
      return markSucceeded(record, record.response.summary, frames);
    } catch (err) {
      return markFailed(record, err);
    }
  },
};

module.exports = provider;
