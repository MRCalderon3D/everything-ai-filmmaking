#!/usr/bin/env node
'use strict';
/**
 * synth-audio.js — render a workspace's score, sound effects, or mix with the
 * local synth provider (Blender Python, no API).
 *
 *   score: audio/score.yaml -> audio/stems/<instrument>.wav
 *   sfx:   audio/sfx.yaml   -> audio/sfx/<cue>.wav
 *   mix:   audio/mix.yaml   -> audio/mix.wav (+ mix.wav.json with LUFS / dBTP)
 *
 * Sample directories in the score resolve against --samples or SYNTH_SAMPLE_ROOT.
 * Every run writes a generation record under generations/audio/.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');
const { findBlender } = require('./lib/blender');
const synth = require('../providers/audio/synth');

const HELP = `
synth-audio.js — local score / sfx / mix rendering.

Usage:
  node scripts/synth-audio.js <score|sfx|mix> --workspace <dir> [--samples <root>] [--dry-run]
`;

const FILES = {
  score: { spec: 'audio/score.yaml', out: 'audio/stems' },
  sfx: { spec: 'audio/sfx.yaml', out: 'audio/sfx' },
  mix: { spec: 'audio/mix.yaml', out: 'audio/mix.wav' },
};

function resolveSpec(task, spec, ws, sampleRoot) {
  const abs = (p, base) => (path.isAbsolute(p) ? p : path.join(base, p));
  if (task === 'score') {
    for (const inst of spec.instruments || []) {
      if (inst.samples) {
        if (!path.isAbsolute(inst.samples) && !sampleRoot) {
          fatal(`instrument "${inst.name}": relative samples path needs --samples or SYNTH_SAMPLE_ROOT`);
        }
        inst.samples = abs(inst.samples, sampleRoot || ws);
        if (!fs.existsSync(inst.samples)) fatal(`instrument "${inst.name}": ${inst.samples} not found`);
      }
    }
  }
  if (task === 'mix') {
    for (const tr of spec.tracks || []) tr.path = abs(tr.path, ws);
  }
  return spec;
}

async function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags, positional } = parseArgs();
  const task = positional[0];
  if (!FILES[task]) fatal('first argument must be score, sfx, or mix');
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const specFile = path.join(ws, FILES[task].spec);
  if (!fs.existsSync(specFile)) fatal(`${specFile} not found`);
  const sampleRoot = flags.samples && flags.samples !== true ? path.resolve(String(flags.samples)) : process.env.SYNTH_SAMPLE_ROOT || null;
  const spec = resolveSpec(task, yaml.parse(fs.readFileSync(specFile, 'utf8')), ws, sampleRoot);
  const jsonRel = path.join('3d', 'logs', `synth-${task}.json`);
  fs.mkdirSync(path.join(ws, '3d', 'logs'), { recursive: true });
  fs.writeFileSync(path.join(ws, jsonRel), JSON.stringify(spec));
  if (task !== 'mix') fs.mkdirSync(path.join(ws, FILES[task].out), { recursive: true });

  const pkg = {
    id: `PP_SH_000_000_SYNTH-${task.toUpperCase()}`,
    shot: null,
    provider: 'synth',
    model: 'synth',
    prompt: `${task} render of ${FILES[task].spec}`,
    parameters: { task, spec_path: jsonRel, out: FILES[task].out, duration_seconds: Math.min(600, spec.duration_s || 0) },
    references: [],
    status: 'compiled',
  };
  const blenderPath = findBlender();
  const reqSpec = synth.compile(pkg, { blenderPath, workspace: ws });
  const started = Date.now();
  const record = await synth.generate(reqSpec, { dryRun: Boolean(flags['dry-run']), blenderPath, workspace: ws });
  const recDir = path.join(ws, 'generations', 'audio');
  fs.mkdirSync(recDir, { recursive: true });
  record.id = `GEN_SH_000_000_${String(fs.readdirSync(recDir).length + 1).padStart(2, '0')}`;
  fs.writeFileSync(path.join(recDir, `${record.id}-${task}.yaml`), yaml.stringify(record));
  console.log(`${task}: ${record.status} in ${((Date.now() - started) / 1000).toFixed(1)} s — ${(record.media_files || []).length} file(s)`);
  if (task === 'mix' && record.status === 'succeeded') {
    const report = JSON.parse(fs.readFileSync(path.join(ws, `${FILES.mix.out}.json`), 'utf8'));
    console.log(`mix: ${report.lufs.toFixed(2)} LUFS, ${report.dbtp.toFixed(2)} dBTP`);
  }
  if (record.status === 'failed') {
    console.error(record.response && record.response.error);
    process.exit(1);
  }
}

main().catch((err) => fatal(err.message));
