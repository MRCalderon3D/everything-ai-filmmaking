#!/usr/bin/env node
'use strict';
/**
 * conform-film.js — assemble rendered frames and the final mix into
 * edit/final/<slug>_master.mov (ProRes 422 HQ, PCM 24-bit) and
 * edit/final/<slug>_delivery.mp4 (H.264 CRF 14, AAC 320k), then check the
 * duration with ffprobe (within one frame of frames/fps).
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');
const { ffmpegConformArgs, gatherFrames } = require('./lib/conform');

const HELP = `
conform-film.js — frames + mix -> master .mov and delivery .mp4.

Usage:
  node scripts/conform-film.js --workspace <dir> --frames <dir>[,<dir>…] --mix <wav>
                               [--slug name] [--fade-frames N] [--ffmpeg <path>]

--frames takes shot folders, or one folder whose subfolders hold the shots.
`;

function listFrameDirs(arg) {
  const dirs = [];
  for (const d of String(arg).split(',').map((s) => path.resolve(s))) {
    if (!fs.existsSync(d)) fatal(`${d} not found`);
    const subs = fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.'));
    if (subs.length && !fs.readdirSync(d).some((f) => /\.(png|exr)$/i.test(f))) {
      for (const s of subs) dirs.push(path.join(d, s.name));
    } else {
      dirs.push(d);
    }
  }
  return dirs;
}

function linkSequence(frames, seqDir) {
  fs.rmSync(seqDir, { recursive: true, force: true });
  fs.mkdirSync(seqDir, { recursive: true });
  const ext = path.extname(frames[0].path);
  frames.forEach((f, i) => {
    const dest = path.join(seqDir, `frame_${String(i + 1).padStart(4, '0')}${ext}`);
    try { fs.linkSync(f.path, dest); } catch (_) { fs.copyFileSync(f.path, dest); }
  });
  return path.join(seqDir, `frame_%04d${ext}`);
}

function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  for (const k of ['workspace', 'frames', 'mix']) if (!flags[k] || flags[k] === true) fatal(`--${k} is required`);
  const ws = path.resolve(String(flags.workspace));
  const project = yaml.parse(fs.readFileSync(path.join(ws, 'project.yaml'), 'utf8'));
  const fps = Number(project.fps || 24);
  const slug = flags.slug && flags.slug !== true ? String(flags.slug)
    : String(project.title || 'film').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const ffmpeg = flags.ffmpeg && flags.ffmpeg !== true ? String(flags.ffmpeg) : 'ffmpeg';

  const dirs = listFrameDirs(flags.frames);
  const frames = gatherFrames(dirs, (d) => fs.readdirSync(d));
  if (!frames.length) fatal('no frames found');
  const gaps = frames.filter((f, i) => i && f.frame !== frames[i - 1].frame + 1).map((f) => f.frame);
  if (gaps.length) fatal(`frame sequence has gaps before frames ${gaps.slice(0, 5).join(', ')}`);
  const seqPattern = linkSequence(frames, path.join(path.dirname(dirs[0]), '.conform-seq'));
  const mix = path.resolve(String(flags.mix));
  const outDir = path.join(ws, 'edit', 'final');
  fs.mkdirSync(outDir, { recursive: true });
  const fade = Number(flags['fade-frames'] || 0);
  const expected = frames.length / fps;

  for (const kind of ['master', 'delivery']) {
    const out = path.join(outDir, `${slug}_${kind === 'master' ? 'master.mov' : 'delivery.mp4'}`);
    const args = ffmpegConformArgs({
      framesPattern: seqPattern, fps, audio: mix, out, kind, fadeOutFrames: fade, totalFrames: frames.length,
    });
    process.stdout.write(`${kind} ... `);
    const res = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8' });
    if (res.status !== 0) fatal(`ffmpeg failed: ${(res.stderr || '').slice(-800)}`);
    const probe = spawnSync(ffmpeg.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'),
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' });
    const dur = parseFloat(probe.stdout);
    const ok = Math.abs(dur - expected) <= 1 / fps + 0.03;
    console.log(`${path.relative(ws, out)} — ${dur.toFixed(3)} s (expected ${expected.toFixed(3)}) ${ok ? 'OK' : 'DURATION MISMATCH'}`);
    if (!ok) process.exitCode = 1;
  }
}

main();
