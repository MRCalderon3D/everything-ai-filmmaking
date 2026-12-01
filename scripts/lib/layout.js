'use strict';
/**
 * Checks a locked 3D layout (3d/layout.yaml, schemas/layout-3d.schema.json)
 * beyond what JSON Schema can say: shots tile [frame_start, frame_end] with no
 * gaps or overlaps, cuts equal the shot starts, and sync points and events lie
 * inside the range. Returns a list of human-readable errors ([] = clean).
 */

function checkLayout(layout) {
  const errors = [];
  const shots = (layout.shots || []).slice().sort((a, b) => a.frame_start - b.frame_start);
  const start = layout.frame_start;
  const end = layout.frame_end;
  if (!shots.length) return ['layout has no shots'];
  for (const s of shots) {
    if (s.frame_end < s.frame_start) errors.push(`${s.id} ends (${s.frame_end}) before it starts (${s.frame_start})`);
  }
  if (shots[0].frame_start !== start) errors.push(`first shot ${shots[0].id} starts at ${shots[0].frame_start}, range starts at ${start}`);
  const last = shots[shots.length - 1];
  if (last.frame_end !== end) errors.push(`last shot ${last.id} ends at ${last.frame_end}, range ends at ${end}`);
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1];
    const b = shots[i];
    if (b.frame_start <= a.frame_end) {
      errors.push(`${a.id} (${a.frame_start}-${a.frame_end}) overlaps ${b.id} (${b.frame_start}-${b.frame_end})`);
    } else if (b.frame_start > a.frame_end + 1) {
      errors.push(`gap: frames ${a.frame_end + 1}-${b.frame_start - 1} between ${a.id} and ${b.id}`);
    }
  }
  if (Array.isArray(layout.cuts)) {
    const want = shots.slice(1).map((s) => s.frame_start);
    const got = layout.cuts.slice().sort((x, y) => x - y);
    if (JSON.stringify(want) !== JSON.stringify(got)) {
      errors.push(`cuts [${got.join(', ')}] differ from shot starts [${want.join(', ')}]`);
    }
  }
  for (const p of layout.sync_points || []) {
    if (p.frame < start || p.frame > end) errors.push(`sync point "${p.label}" at ${p.frame} is outside ${start}-${end}`);
  }
  for (const e of layout.events || []) {
    if (e.frame_start < start || e.frame_end > end || e.frame_end < e.frame_start) {
      errors.push(`event ${e.kind} ${e.frame_start}-${e.frame_end} is outside ${start}-${end} or reversed`);
    }
  }
  return errors;
}

module.exports = { checkLayout };
