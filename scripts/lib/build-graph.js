'use strict';
/**
 * Build graph for a 3D workspace (3d/build.yaml): order steps, hash their
 * inputs, find what is stale, and run the stale steps through headless
 * Blender. Pure planning functions; runBuild takes an injectable runner.
 *
 * Step: { name, script, blend_in?, inputs?: [paths], outputs?: [paths], deps?: [names], args?: {} }
 * inputs are extra files a script reads (e.g. 3d/layout.yaml); they are hashed too.
 */

const crypto = require('crypto');
const path = require('path');

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Topological order, stable by declaration order. Throws on unknown deps or cycles. */
function orderSteps(steps) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  for (const s of steps) {
    for (const d of s.deps || []) {
      if (!byName.has(d)) throw new Error(`unknown dep "${d}" in step "${s.name}"`);
    }
  }
  const done = new Set();
  const visiting = [];
  const out = [];
  function visit(step) {
    if (done.has(step.name)) return;
    const at = visiting.indexOf(step.name);
    if (at !== -1) {
      throw new Error(`dependency cycle: ${visiting.slice(at).concat(step.name).join(' -> ')}`);
    }
    visiting.push(step.name);
    for (const d of step.deps || []) visit(byName.get(d));
    visiting.pop();
    done.add(step.name);
    out.push(step);
  }
  for (const s of steps) visit(s);
  return out;
}

/** sha256 over script content, blend_in content, sorted args and dep hashes. */
function stepHash(step, readFile, depHashes) {
  const h = crypto.createHash('sha256');
  h.update(`script:${step.script}\n`);
  h.update(readFile(step.script));
  if (step.blend_in) {
    h.update(`\nblend_in:${step.blend_in}\n`);
    let content;
    try {
      content = crypto.createHash('sha256').update(readFile(step.blend_in)).digest('hex');
    } catch (_) {
      content = 'missing'; // produced by an upstream step that has not run yet
    }
    h.update(content);
  }
  for (const input of (step.inputs || []).slice().sort()) {
    h.update(`\ninput:${input}\n`);
    let content;
    try {
      content = crypto.createHash('sha256').update(readFile(input)).digest('hex');
    } catch (_) {
      content = 'missing'; // an upstream step's output on a clean checkout
    }
    h.update(content);
  }
  h.update(`\nargs:${stableJson(step.args || {})}`);
  for (const d of (step.deps || []).slice().sort()) h.update(`\ndep:${d}=${depHashes[d] || ''}`);
  return h.digest('hex');
}

/** Hashes for every step of an ordered list (dependencies first). */
function computeHashes(ordered, readFile) {
  const hashes = {};
  for (const step of ordered) hashes[step.name] = stepHash(step, readFile, hashes);
  return hashes;
}

/** Names of steps whose hash changed or whose outputs are missing, plus everything downstream. */
function staleSteps(ordered, state, hashes, exists) {
  const stale = new Set();
  for (const step of ordered) {
    const changed = state[step.name] !== hashes[step.name];
    const missing = (step.outputs || []).some((o) => !exists(o));
    const upstream = (step.deps || []).some((d) => stale.has(d));
    if (changed || missing || upstream) stale.add(step.name);
  }
  return ordered.filter((s) => stale.has(s.name)).map((s) => s.name);
}

function ancestorsOf(name, byName, acc = new Set()) {
  for (const d of (byName.get(name).deps || [])) {
    if (!acc.has(d)) { acc.add(d); ancestorsOf(d, byName, acc); }
  }
  return acc;
}

/**
 * Run stale steps in order. Options:
 *   steps, state, readFile, exists, runner(args, opts) -> {code, durationMs, tail},
 *   workspace, blenderPath, only (step name), force, dryRun, saveState(state),
 *   pythonPaths ([dirs] added to Blender's sys.path), logDir, argsFor(step) -> string[]
 * Returns { planned, ran, failed?, tail?, state }.
 */
async function runBuild(opts) {
  const { steps, readFile, exists, runner, workspace, blenderPath } = opts;
  const state = Object.assign({}, opts.state || {});
  const ordered = orderSteps(steps);
  const byName = new Map(ordered.map((s) => [s.name, s]));
  if (opts.only && !byName.has(opts.only)) throw new Error(`unknown step "${opts.only}"`);
  const hashes = computeHashes(ordered, readFile);
  let planned;
  if (opts.force) {
    planned = opts.only ? [opts.only] : ordered.map((s) => s.name);
  } else {
    planned = staleSteps(ordered, state, hashes, exists);
    if (opts.only) {
      const scope = ancestorsOf(opts.only, byName);
      scope.add(opts.only);
      planned = planned.filter((n) => scope.has(n));
    }
  }
  const result = { planned, ran: [], state };
  if (opts.dryRun) return result;
  const { blenderArgs } = require('./blender');
  for (const name of planned) {
    const step = byName.get(name);
    // Re-hash now: an upstream step that just ran may have produced this step's blend_in.
    hashes[name] = stepHash(step, readFile, hashes);
    const ws = workspace || '.';
    const args = blenderArgs({
      blend: step.blend_in ? path.join(ws, step.blend_in) : null,
      script: path.join(ws, step.script),
      scriptArgs: ['--workspace', ws, '--step', name, '--args', JSON.stringify(step.args || {})],
      factoryStartup: true, // user add-ons never load in builds (an MCP add-on would start a server)
      pythonPaths: opts.pythonPaths || [],
    });
    const logFile = opts.logDir ? path.join(opts.logDir, `${name}.log`) : null;
    const res = await runner(args, { blenderPath, logFile, cwd: ws });
    if (res.code !== 0) {
      result.failed = name;
      result.tail = res.tail || [];
      return result;
    }
    state[name] = hashes[name];
    result.ran.push(name);
    if (opts.saveState) opts.saveState(state);
  }
  return result;
}

/** Where blender-run mirrors a 3d/ YAML file as JSON: 3d/x/y.yaml -> 3d/.json/x/y.json. */
function jsonMirrorPath(rel) {
  const parts = rel.split('/');
  return ['3d', '.json', ...parts.slice(1)].join('/').replace(/\.ya?ml$/i, '.json');
}

module.exports = { jsonMirrorPath, orderSteps, stepHash, computeHashes, staleSteps, runBuild, stableJson };
