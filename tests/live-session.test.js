'use strict';
/** live-session: clock-stamped session log, versioned saves, and the export hand-over snippet. */

const assert = require('assert');
const yaml = require('../scripts/lib/yaml');
const {
  formatStamp, appendRow, versionOf, nextVersionPath, checkBlend, buildStepSnippet, LOG_HEADER, relInWorkspace,
} = require('../scripts/lib/live-session');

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
const path = require('path');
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

console.log('live-session: OK');
