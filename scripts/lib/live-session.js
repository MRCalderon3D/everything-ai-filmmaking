'use strict';
/**
 * Pure helpers for live-session.js: the clock-stamped session log
 * (3d/reviews/session-log.md), versioned .blend saves, and the build-step
 * snippet printed after an export.
 */

const path = require('path');

const LOG_HEADER = [
  '# Live session log',
  '',
  'Rows are appended by `npm run live -- log`, which stamps the local time from the clock.',
  'Never type a time by hand: a log reconstructed from memory is how two rows end up with the',
  'same minute.',
  '',
  '| Time | Milestone | File | Notes |',
  '|---|---|---|---|',
  '',
].join('\n');

const pad = (n) => String(n).padStart(2, '0');

/** Local wall-clock time, minutes precision: 2026-12-02 09:05. */
function formatStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const cell = (s) => String(s == null ? '' : s).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();

/** Append one row to the log text (null = no log yet, so the header is written first). */
function appendRow(existing, { time, milestone, blend = null, notes = '' }) {
  if (!milestone || !String(milestone).trim()) throw new Error('a log row needs a milestone');
  // Trailing blank lines are trimmed: a blank line before the row would end the Markdown table.
  const text = existing && existing.trim() ? `${existing.replace(/\r\n/g, '\n').replace(/\s+$/, '')}\n` : LOG_HEADER;
  const file = blend ? `\`${blend}\`` : '';
  return `${text}| ${cell(time)} | ${cell(milestone)} | ${file} | ${cell(notes)} |\n`;
}

/** Version number of a <name>_v###.blend path, or null. */
function versionOf(p) {
  const m = /_v(\d{3,})\.blend$/.exec(String(p));
  return m ? Number(m[1]) : null;
}

/** The next free 3d/blend/<name>_v###.blend, given the file names in 3d/blend/. */
function nextVersionPath(files, name, dir = '3d/blend') {
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_v(\\d{3,})\\.blend$`);
  const top = files.reduce((n, f) => {
    const m = re.exec(path.basename(f));
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  return `${dir}/${name}_v${String(top + 1).padStart(3, '0')}.blend`;
}

/** A --blend given absolute or relative, as a workspace-relative POSIX path; refuses paths outside it. */
function relInWorkspace(ws, p) {
  const rel = path.relative(ws, path.resolve(ws, p));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`${p} is outside the workspace ${ws}`);
  return rel.split(path.sep).join('/');
}

/** A logged .blend must already be saved and must be a versioned file. */
function checkBlend(rel, { exists }) {
  if (!exists(rel)) throw new Error(`${rel} not found: save the version first, then log it`);
  if (versionOf(rel) === null) throw new Error(`${rel} is not versioned: save live work as 3d/blend/<name>_v###.blend`);
}

/** Files a previous export left in an export folder: .py files carrying the export header, and scene.json. */
function previousExportFiles(entries) {
  return entries
    .filter(({ name, head }) => name === 'scene.json' || (name.endsWith('.py') && String(head).startsWith('# Exported from ')))
    .map(({ name }) => name);
}

// Double-quoted YAML scalar: JSON string syntax is valid YAML, so # and ": " in names stay text.
const q = (s) => JSON.stringify(String(s));

/** YAML build steps that re-run exported text-block scripts on the live .blend. */
function buildStepSnippet({ stem, blend, scripts }) {
  const lines = [
    `# Candidate build steps for the text blocks exported from ${blend}.`,
    '# Keep the ones that redo work (performance bakes, light keys); drop helper libraries.',
    '# Each runs headless on the saved live file, so text blocks it exec()s are still there.',
    '# Each script must save its result (bpy.ops.wm.save_as_mainfile) to the path in outputs.',
    'steps:',
  ];
  let prev = null;
  for (const s of scripts) {
    const base = path.basename(s, '.py').replace(/[^A-Za-z0-9_]+/g, '_');
    const name = `live_${base}`;
    lines.push(`  - name: ${name}`);
    lines.push(`    script: ${q(s)}`);
    lines.push(`    blend_in: ${q(prev ? `3d/blend/${stem}_${prev}.blend` : blend)}`);
    if (prev) lines.push(`    deps: [live_${prev}]`);
    lines.push(`    outputs: [${q(`3d/blend/${stem}_${base}.blend`)}]`);
    prev = base;
  }
  return `${lines.join('\n')}\n`;
}

module.exports = { LOG_HEADER, formatStamp, appendRow, versionOf, nextVersionPath, checkBlend, buildStepSnippet, relInWorkspace, previousExportFiles };
