'use strict';
/** live-session: clock-stamped session log, versioned saves, and the export hand-over snippet. */

const assert = require('assert');
const yaml = require('../scripts/lib/yaml');
const {
  formatStamp, appendRow, versionOf, nextVersionPath, checkBlend, buildStepSnippet, LOG_HEADER, relInWorkspace,
  previousExportFiles,
} = require('../scripts/lib/live-session');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// local wall-clock stamp, minutes precision
assert.strictEqual(formatStamp(new Date(2026, 11, 2, 9, 5, 59)), '2026-12-02 09:05');

// the first row creates the header; later rows append below it
const one = appendRow(null, { time: '2026-12-02 10:06', milestone: 'Session start', notes: 'Opened v000.' });
assert.ok(one.startsWith(LOG_HEADER), one);
assert.ok(one.endsWith('| 2026-12-02 10:06 | Session start |  | Opened v000. |\n'), JSON.stringify(one));
const two = appendRow(one, { time: '2026-12-02 10:13', milestone: 'v001 characters', blend: '3d/blend/hero_v001.blend', notes: 'a | b' });
assert.strictEqual(two.split(LOG_HEADER).length, 2, 'header written once');
assert.ok(two.endsWith('| 2026-12-02 10:13 | v001 characters | `3d/blend/hero_v001.blend` | a \\| b |\n'), JSON.stringify(two));
assert.throws(() => appendRow(one, { time: '2026-12-02 10:14', milestone: '' }), /milestone/);

// trailing blank lines never push the new row out of the table
const padded = appendRow(`${one.replace(/\n/g, '\r\n')}\r\n\r\n`, { time: 't', milestone: 'm' });
assert.ok(/\| Opened v000\. \|\n\| t \| m \|/.test(padded), JSON.stringify(padded));

// --blend may be absolute or relative, but must sit inside the workspace
const ws = path.resolve('/films/ws');
assert.strictEqual(relInWorkspace(ws, '3d/blend/a_v001.blend'), '3d/blend/a_v001.blend');
assert.strictEqual(relInWorkspace(ws, path.join(ws, '3d', 'blend', 'a_v001.blend')), '3d/blend/a_v001.blend');
assert.throws(() => relInWorkspace(ws, '../other/a_v001.blend'), /outside the workspace/);

// versions
assert.strictEqual(versionOf('3d/blend/quack_b_v007.blend'), 7);
assert.strictEqual(versionOf('3d/blend/quack_b.blend'), null);
assert.strictEqual(nextVersionPath([], 'hero'), '3d/blend/hero_v001.blend');
assert.strictEqual(
  nextVersionPath(['hero_v001.blend', 'hero_v009.blend', 'hero_v010.blend1', 'other_v050.blend'], 'hero'),
  '3d/blend/hero_v010.blend');

// a logged file must exist and be versioned
assert.throws(() => checkBlend('3d/blend/hero_v002.blend', { exists: () => false }), /not found.*save/);
assert.throws(() => checkBlend('3d/blend/hero.blend', { exists: () => true }), /versioned/);
assert.doesNotThrow(() => checkBlend('3d/blend/hero_v002.blend', { exists: () => true }));

// export snippet: one build step per exported script, each re-run on the live file
const snippet = buildStepSnippet({
  stem: 'quack_b_v007', blend: '3d/blend/quack_b_v007.blend',
  scripts: ['3d/scripts/live/quack_b_v007/b_perform_pip.py', '3d/scripts/live/quack_b_v007/b_perform_ducks.py'],
});
const steps = yaml.parse(snippet.replace(/^#.*$/gm, '')).steps;
assert.deepStrictEqual(steps.map((s) => s.name), ['live_b_perform_pip', 'live_b_perform_ducks']);
assert.strictEqual(steps[0].blend_in, '3d/blend/quack_b_v007.blend');
assert.strictEqual(steps[0].script, '3d/scripts/live/quack_b_v007/b_perform_pip.py');
assert.ok(/save/i.test(snippet), 'the snippet says each step must save its output');

// snippet values are quoted, so names with YAML syntax in them still parse
const odd = buildStepSnippet({
  stem: 'take #2: final', blend: '3d/blend/take #2: final_v001.blend',
  scripts: ['3d/scripts/live/take #2: final/perf: pip.py'],
});
const oddSteps = yaml.parse(odd.replace(/^#.*$/gm, '')).steps;
assert.strictEqual(oddSteps[0].blend_in, '3d/blend/take #2: final_v001.blend');
assert.strictEqual(oddSteps[0].script, '3d/scripts/live/take #2: final/perf: pip.py');
assert.deepStrictEqual(oddSteps[0].outputs, ['3d/blend/take #2: final_perf_pip.blend']);

// a previous export: exported .py files (by their header) and scene.json; other files are not ours
assert.deepStrictEqual(previousExportFiles([
  { name: 'b_anim_lib.py', head: '# Exported from 3d/blend/q_v007.blend, text block "b_anim_lib".' },
  { name: 'scene.json', head: '{' },
  { name: 'notes.md', head: '# my notes' },
  { name: 'mine.py', head: 'import bpy' },
]), ['b_anim_lib.py', 'scene.json']);

// export refuses to write over a previous export without --force, before Blender is needed
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-live-'));
  fs.writeFileSync(path.join(tmp, 'project.yaml'), 'title: T\n');
  fs.mkdirSync(path.join(tmp, '3d', 'blend'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '3d', 'blend', 'q_v001.blend'), '');
  const out = path.join(tmp, '3d', 'scripts', 'live', 'q_v001');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'perf.py'), '# Exported from 3d/blend/q_v001.blend, text block "perf".\n');
  let err = null;
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'live-session.js'), 'export',
      '--workspace', tmp, '--blend', '3d/blend/q_v001.blend'], { stdio: 'pipe', env: { ...process.env, BLENDER_PATH: path.join(tmp, 'no-blender') } });
  } catch (e) { err = e; }
  assert.ok(err, 'export over a previous export must fail without --force');
  assert.match(String(err.stderr), /already holds an export.*--force/);
  assert.ok(fs.existsSync(path.join(out, 'perf.py')), 'the earlier export is left alone');
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('live-session: OK');
