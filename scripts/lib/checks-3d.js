'use strict';
/**
 * Pure helpers for check-3d.js: resolve a 3d/checks.yaml spec into the job the
 * Blender runner executes, list the frames to scan, and summarize its report.
 */

const fs = require('fs');
const path = require('path');
const schemaLib = require('./schema');

let SCHEMA = null;
/** Schema errors for a parsed 3d/checks.yaml, as "path: message" strings. */
function specErrors(spec) {
  SCHEMA = SCHEMA || JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'schemas', 'checks-3d.schema.json'), 'utf8'));
  const res = schemaLib.validate(SCHEMA, spec);
  return res.valid ? [] : res.errors.map((e) => `${e.path || '/'}: ${e.message}`);
}

function validRange(r) {
  return Array.isArray(r) && r.length === 2 && r.every(Number.isInteger) && r[0] <= r[1];
}

/**
 * spec: parsed 3d/checks.yaml. opts: { layout, blend, frames } where blend and
 * frames ([start, end]) override the spec and the layout gives the fallback range.
 */
function resolveSpec(spec = {}, { layout = null, blend = null, frames = null } = {}) {
  const errors = specErrors(spec);
  if (errors.length) throw new Error(`3d/checks.yaml does not match checks-3d.schema.json: ${errors.slice(0, 5).join('; ')}`);
  const out = {
    blend: blend || spec.blend || null,
    every: spec.every || 1,
    contacts: spec.contacts || [],
    feet: spec.feet || [],
    limbs: spec.limbs || [],
  };
  if (!out.blend) throw new Error('no .blend to check: set blend in 3d/checks.yaml or pass --blend');
  let range = frames || spec.frames || null;
  if (!range && layout && Number.isInteger(layout.frame_start) && Number.isInteger(layout.frame_end)) {
    range = [layout.frame_start, layout.frame_end];
  }
  if (!range) throw new Error('no frame range: set frames in 3d/checks.yaml, pass --frames, or lock 3d/layout.yaml');
  if (!validRange(range)) throw new Error(`bad frame range ${JSON.stringify(range)}: want [start, end] integers, start <= end`);
  out.frames = range.slice();
  if (!out.contacts.length && !out.feet.length && !out.limbs.length) {
    throw new Error('no checks in the spec: add contacts, feet or limbs');
  }
  return out;
}

/** Frames from start to end every `every` frames, always including the last one. */
function frameList([start, end], every = 1) {
  const step = Math.max(1, Math.floor(every));
  const out = [];
  for (let f = start; f <= end; f += step) out.push(f);
  if (out[out.length - 1] !== end) out.push(end);
  return out;
}

/** Human-readable lines for a runner report, plus ok = no failures. */
function summarize(report) {
  const lines = [`frames ${report.frames.join('-')}`];
  for (const c of report.contacts || []) {
    const hits = c.hits && c.hits.length ? `, ${c.hits.length} intersecting frame(s)` : '';
    lines.push(`contact ${c.a} / ${c.b}: closest ${c.closest_mm} mm at frame ${c.closest_frame}${hits}`);
  }
  for (const f of report.feet || []) {
    lines.push(`foot ${f.point}: slide ${f.max_slide_mm} mm${f.frame != null ? ` at frame ${f.frame}` : ''} (limit ${f.limit_mm} mm)`);
  }
  for (const l of report.limbs || []) {
    lines.push(`limb ${l.limb}: longest ${Number(l.max_length_m).toFixed(4)} m at frame ${l.frame} (limit ${l.limit_m} m)`);
  }
  for (const x of report.failures || []) lines.push(`FAIL ${x.check} ${x.what}: ${x.detail}`);
  return { ok: !(report.failures || []).length, lines };
}

module.exports = { resolveSpec, frameList, summarize, specErrors };
