'use strict';
/**
 * Local synthesis audio provider (no API, no key).
 * Renders a score to stems through a sample library, synthesizes sound
 * effects, and mixes to a loudness target with true-peak limiting, all in
 * Blender's bundled Python (numpy). compile() is pure; generate() is dry-run
 * by default and runs Blender headless when live.
 *
 * Prompt-package parameters: task (score | sfx | mix), spec_path (JSON spec,
 * workspace-relative), out (directory for score/sfx, .wav for mix).
 */

const fs = require('fs');
const path = require('path');
const { checkCapabilities, makeRecord, markSucceeded, markFailed, hashObject, packageParams } = require('../lib/common');
const { findBlender, blenderArgs, runBlender } = require('../../scripts/lib/blender');

const TASKS = ['score', 'sfx', 'mix'];
const RUN_PY = path.join(__dirname, 'synth', 'run.py');

const provider = {
  id: 'synth',
  kind: 'audio',
  label: 'Local synthesis (sampler, sound-effect recipes, mixdown) in Blender Python',
  env: [],
  capabilities: {
    maxDurationSeconds: 600,
    voiceCloning: false,
    formats: ['wav'],
  },

  compile(promptPackage, options = {}) {
    checkCapabilities(promptPackage, provider.capabilities, provider.id);
    const params = packageParams(promptPackage);
    const task = params.task || 'score';
    if (!TASKS.includes(task)) throw new Error(`synth: task must be one of ${TASKS.join(', ')} (got "${task}")`);
    const specPath = params.spec_path || 'audio/score.json';
    const out = params.out || (task === 'mix' ? 'audio/mix.wav' : 'audio/stems');
    const ws = options.workspace || '.';
    const args = blenderArgs({
      script: RUN_PY,
      factoryStartup: true,
      pythonPaths: [path.join(__dirname)],
      scriptArgs: ['--task', task, '--spec', path.join(ws, specPath), '--out', path.join(ws, out)],
    });
    return {
      provider: provider.id,
      kind: provider.kind,
      model: options.model || (promptPackage.model !== 'pending' && promptPackage.model) || 'synth',
      endpoint: null,
      method: null,
      body: { task, spec_path: specPath, out, args, blender_path: options.blenderPath || null },
      meta: {
        shot_id: promptPackage.shot || null,
        asset_id: promptPackage.asset || null,
        prompt_package_id: promptPackage.id || null,
        prompt_package_hash: hashObject(promptPackage),
      },
    };
  },

  async generate(requestSpec, { dryRun = true, blenderPath, workspace, runner = runBlender } = {}) {
    const record = makeRecord(requestSpec, {
      notes: 'synth: rendered locally from a score/sfx/mix spec; instruments are sample-library recordings, every effect is synthesized.',
    });
    if (dryRun) return record;
    const exe = blenderPath || requestSpec.body.blender_path || findBlender();
    if (!exe || !fs.existsSync(exe)) throw new Error('Blender not found: install Blender or set BLENDER_PATH');
    try {
      const res = await runner(requestSpec.body.args, { blenderPath: exe, cwd: workspace || process.cwd() });
      if (res.code !== 0) return markFailed(record, new Error(`Blender exited ${res.code}: ${(res.tail || []).slice(-4).join(' | ')}`));
      const out = path.resolve(workspace || process.cwd(), requestSpec.body.out);
      const media = requestSpec.body.task === 'mix' ? [out]
        : fs.readdirSync(out).filter((f) => f.endsWith('.wav')).map((f) => path.join(out, f));
      return markSucceeded(record, `${requestSpec.body.task}: ${media.length} file(s)`, media);
    } catch (err) {
      return markFailed(record, err);
    }
  },
};

module.exports = provider;
