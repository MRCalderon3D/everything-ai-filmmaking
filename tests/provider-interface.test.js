'use strict';
/**
 * All 12 providers export the contracted interface; compile() produces a
 * request spec from a schema-shaped prompt package; generate() defaults to
 * dry-run and returns a generation-record object without touching the
 * network.
 */

const assert = require('assert');
const path = require('path');
const { listProviders } = require('../scripts/lib/providers');

const ROOT = path.resolve(__dirname, '..');

function providerTag(id) {
  return id.toUpperCase().replace(/[^A-Z0-9_-]+/g, '-');
}

/** A prompt package per schemas/prompt-package.schema.json, fitted to caps. */
function samplePackage(kind, provider) {
  const caps = provider.capabilities || {};
  const refCount = Math.min(2, typeof caps.referenceImages === 'number' ? caps.referenceImages : 2);
  const pkg = {
    id: `PP_SH_004_002_${providerTag(provider.id)}`,
    shot: 'SH_004_002',
    provider: provider.id,
    model: 'pending',
    prompt: 'Medium close-up, slow dolly-in. Mara slides into the corner booth of a rain-streaked diner at night, neon reflections on the window. Dialogue: "You came back."',
    negative_prompt: 'blurry, extra fingers',
    parameters: {
      aspect_ratio: (caps.aspectRatios && caps.aspectRatios[0]) || '16:9',
      seed: 41,
    },
    references: Array.from({ length: refCount }, (_, i) => ({
      asset_id: `CHAR_MARA_FACE_MASTER_V0${i + 1}`,
      role: i === 0 ? 'facial_identity' : 'spatial_geometry',
      image_path: `references/CHAR_MARA_FACE_MASTER_V0${i + 1}.png`,
    })),
    start_frame: null,
    end_frame: null,
    status: 'compiled',
  };
  if (kind === 'video') {
    pkg.parameters.duration_seconds = Math.min(5, caps.maxDurationSeconds || 5);
    pkg.start_frame = 'generations/SH_004_001/last.png';
  }
  return pkg;
}

async function checkProvider(entry) {
  const file = path.join(ROOT, ...entry.file.split('/'));
  const mod = require(file);

  // exact interface
  assert.deepStrictEqual(Object.keys(mod).sort(),
    ['capabilities', 'compile', 'env', 'generate', 'id', 'kind', 'label'].sort(),
    `${entry.file}: must export exactly id/kind/label/env/capabilities/compile/generate`);
  assert.strictEqual(mod.id, entry.id, `${entry.file}: id mismatch`);
  assert.strictEqual(mod.kind, entry.kind, `${entry.file}: kind mismatch`);
  assert.strictEqual(typeof mod.label, 'string');
  assert.deepStrictEqual(mod.env, entry.env, `${entry.file}: env differs from manifest`);
  assert.deepStrictEqual(mod.capabilities, entry.capabilities,
    `${entry.file}: capabilities differ from manifest`);
  assert.strictEqual(typeof mod.compile, 'function');
  assert.strictEqual(typeof mod.generate, 'function');

  // compile() a sample package
  const pkg = samplePackage(entry.kind, mod);
  const spec = mod.compile(pkg);
  assert.strictEqual(spec.provider, mod.id);
  assert.strictEqual(spec.kind, mod.kind);
  assert.ok(typeof spec.model === 'string' && spec.model.length, `${entry.file}: spec.model missing`);
  assert.ok('endpoint' in spec && 'body' in spec, `${entry.file}: spec needs endpoint + body`);
  assert.ok(spec.meta && spec.meta.shot_id === 'SH_004_002', `${entry.file}: spec.meta.shot_id`);
  assert.strictEqual(spec.meta.prompt_package_id, pkg.id, `${entry.file}: spec.meta.prompt_package_id`);
  assert.ok(spec.meta.prompt_package_hash, `${entry.file}: spec.meta.prompt_package_hash`);
  const specJson = JSON.stringify(spec);
  for (const envName of mod.env) {
    const val = process.env[envName];
    if (val && val.length > 3) {
      assert.ok(!specJson.includes(val), `${entry.file}: request spec leaked ${envName}`);
    }
  }

  // model override is honored ('pending' placeholder must not win)
  const overridden = mod.compile(pkg, { model: 'custom/model-id' });
  assert.strictEqual(overridden.model, 'custom/model-id', `${entry.file}: options.model ignored`);
  const pinned = mod.compile(Object.assign({}, pkg, { model: 'package/pinned-model' }));
  assert.strictEqual(pinned.model, 'package/pinned-model', `${entry.file}: package model ignored`);

  // capability enforcement (video duration)
  if (entry.kind === 'video' && mod.capabilities.maxDurationSeconds) {
    const over = Object.assign({}, pkg, {
      parameters: Object.assign({}, pkg.parameters, {
        duration_seconds: mod.capabilities.maxDurationSeconds + 5,
      }),
    });
    assert.throws(() => mod.compile(over), /exceeds|violates/,
      `${entry.file}: over-duration package must be rejected`);
  }

  // generate() dry-run by default: no network, returns a generation record
  const record = await mod.generate(spec);
  assert.ok(record && typeof record === 'object', `${entry.file}: generate must return a record`);
  assert.ok(['dry_run', 'pending'].includes(record.status),
    `${entry.file}: default generate() status was ${record.status}`);
  assert.strictEqual(record.provider, mod.id);
  assert.strictEqual(record.kind, mod.kind);
  assert.strictEqual(record.shot, 'SH_004_002');
  assert.strictEqual(record.prompt_package, pkg.id);
  assert.ok(record.id && record.created_at, `${entry.file}: record needs id + created_at`);
  assert.ok(Array.isArray(record.media_files), `${entry.file}: record.media_files must be an array`);
  assert.ok(record.cost && record.cost.currency === 'USD' && record.cost.estimated === true,
    `${entry.file}: record.cost must be an estimated USD amount`);
  assert.ok(record.request && record.request.summary, `${entry.file}: record.request.summary required`);
  const recJson = JSON.stringify(record);
  for (const envName of mod.env) {
    const val = process.env[envName];
    if (val && val.length > 3) {
      assert.ok(!recJson.includes(val), `${entry.file}: record leaked ${envName}`);
    }
  }
  return mod;
}

/** A render job per schemas/render-job.schema.json. */
function sampleRenderJob() {
  return {
    id: 'RJ_SH_001_002_BENCH',
    shot: 'SH_001_002',
    blend: '3d/blend/sh_001_002.blend',
    frame_start: 85,
    frame_end: 156,
    frames: [85, 120, 156],
    preset: 'benchmark',
    samples: 128,
    resolution: '1920x800',
    format: 'png16',
    output_dir: 'D:/eaf-wick/renders/a/SH_001_002',
  };
}

async function checkRenderProvider(entry) {
  const mod = require(path.join(ROOT, ...entry.file.split('/')));
  assert.deepStrictEqual(Object.keys(mod).sort(),
    ['capabilities', 'compile', 'env', 'generate', 'id', 'kind', 'label'].sort(),
    `${entry.file}: must export exactly id/kind/label/env/capabilities/compile/generate`);
  assert.strictEqual(mod.id, entry.id);
  assert.strictEqual(mod.kind, 'render');
  assert.deepStrictEqual(mod.env, entry.env);
  assert.deepStrictEqual(mod.capabilities, entry.capabilities);
  const job = sampleRenderJob();
  const spec = mod.compile(job, { blenderPath: 'C:/Blender/blender.exe' });
  assert.strictEqual(spec.provider, mod.id);
  assert.strictEqual(spec.kind, 'render');
  assert.strictEqual(spec.model, 'blender');
  assert.ok(Array.isArray(spec.body.args), `${entry.file}: body.args must be an array`);
  assert.deepStrictEqual(spec.body.frames, [85, 120, 156]);
  assert.strictEqual(spec.meta.render_job_id, job.id);
  assert.strictEqual(spec.meta.shot_id, 'SH_001_002');
  assert.ok(spec.meta.render_job_hash);
  assert.throws(() => mod.compile(Object.assign({}, job, { frame_end: 10 })), /frame_end/,
    `${entry.file}: frame_end before frame_start must be rejected`);
  const rec = await mod.generate(spec);
  assert.strictEqual(rec.status, 'dry_run', `${entry.file}: default generate() must be dry_run`);
  assert.strictEqual(rec.kind, 'render');
  assert.strictEqual(rec.render_job, job.id);
  return { mod, spec };
}

async function main() {
  const all = listProviders();
  const providers = all.filter((p) => p.kind !== 'render');
  const renderProviders = all.filter((p) => p.kind === 'render');
  assert.strictEqual(providers.length, 15, `expected 15 generation providers, got ${providers.length}`);
  assert.deepStrictEqual(renderProviders.map((p) => p.id).sort(), ['blender-headless', 'blender-mcp']);

  const renderResults = {};
  for (const entry of renderProviders) renderResults[entry.id] = await checkRenderProvider(entry);

  // blender-headless: live run refuses cleanly when Blender cannot be found
  {
    const { mod, spec } = renderResults['blender-headless'];
    await assert.rejects(() => mod.generate(spec, { dryRun: false, blenderPath: 'Z:/missing/blender.exe' }),
      /BLENDER_PATH/, 'live render without a Blender binary must name BLENDER_PATH');
    const ran = [];
    const rec = await mod.generate(spec, { dryRun: true, runner: (...a) => ran.push(a) });
    assert.strictEqual(ran.length, 0, 'dry-run must not spawn Blender');
    assert.strictEqual(rec.status, 'dry_run');
  }
  // blender-mcp: always instructions for the harness, never a spawn
  {
    const { mod, spec } = renderResults['blender-mcp'];
    const rec = await mod.generate(spec, { dryRun: false });
    assert.strictEqual(rec.status, 'dry_run', 'blender-mcp must always return dry_run');
    assert.ok(/execute_blender_code/.test(rec.notes || ''), 'blender-mcp notes must name execute_blender_code');
    // the live Blender's working directory is unknown: every path in the code must be absolute
    const lib = path.join(ROOT, 'providers', 'render', 'blender');
    assert.ok(spec.body.code.includes(JSON.stringify(lib)), 'blender-mcp code must import from the absolute lib path');
    const rel = mod.compile(sampleRenderJob(), { workspace: 'production' });
    assert.ok(rel.body.code.includes(JSON.stringify(path.resolve('production'))), 'a relative workspace is resolved');
  }

  for (const entry of providers) {
    await checkProvider(entry);
  }

  // dry-run records satisfy the real generation-record schema when present
  const schemaFile = path.join(ROOT, 'schemas', 'generation-record.schema.json');
  const fs = require('fs');
  if (fs.existsSync(schemaFile)) {
    const schemaLib = require('../scripts/lib/schema');
    const recordSchema = JSON.parse(fs.readFileSync(schemaFile, 'utf8'));
    const veoMod = require(path.join(ROOT, 'providers', 'video', 'veo.js'));
    const spec = veoMod.compile(samplePackage('video', veoMod));
    spec.meta.record_id = 'GEN_SH_004_002_01';
    const rec = await veoMod.generate(spec);
    const check = schemaLib.validate(recordSchema, rec);
    assert.ok(check.valid,
      `veo dry-run record violates generation-record.schema.json: ${JSON.stringify(check.errors.slice(0, 5))}`);
    const renderRec = await renderResults['blender-headless'].mod.generate(renderResults['blender-headless'].spec);
    const rcheck = schemaLib.validate(recordSchema, renderRec);
    assert.ok(rcheck.valid,
      `blender-headless dry-run record violates generation-record.schema.json: ${JSON.stringify(rcheck.errors.slice(0, 5))}`);
  }

  // no-API providers always dry_run, even when asked to run live
  const harnessNative = require(path.join(ROOT, 'providers', 'image', 'harness-native.js'));
  const hnPkg = samplePackage('image', harnessNative);
  hnPkg.references = [];
  const hnRecord = await harnessNative.generate(harnessNative.compile(hnPkg), { dryRun: false });
  assert.strictEqual(hnRecord.status, 'dry_run', 'harness-native must always return dry_run');
  assert.ok(hnRecord.notes && /harness/i.test(hnRecord.notes));

  // synth: dry-run by default, compiles a Blender command for the requested task
  const synth = require(path.join(ROOT, 'providers', 'audio', 'synth.js'));
  const synthPkg = samplePackage('audio', synth);
  synthPkg.parameters.task = 'mix';
  synthPkg.parameters.spec_path = 'audio/mix.json';
  synthPkg.parameters.out = 'audio/mix.wav';
  const synthSpec = synth.compile(synthPkg, { blenderPath: 'C:/Blender/blender.exe' });
  assert.ok(synthSpec.body.args.includes('--task') && synthSpec.body.args.includes('mix'), 'synth args carry the task');
  assert.throws(() => synth.compile(Object.assign({}, synthPkg, { parameters: Object.assign({}, synthPkg.parameters, { task: 'sing' }) })),
    /task must be one of/);
  assert.strictEqual((await synth.generate(synthSpec)).status, 'dry_run');

  const local = require(path.join(ROOT, 'providers', 'audio', 'local.js'));
  const localRecord = await local.generate(local.compile(samplePackage('audio', local)), { dryRun: false });
  assert.strictEqual(localRecord.status, 'dry_run', 'local audio must always return dry_run');

  // live mode refuses without env vars
  const veo = require(path.join(ROOT, 'providers', 'video', 'veo.js'));
  if (!process.env.GOOGLE_API_KEY) {
    const spec = veo.compile(samplePackage('video', veo));
    await assert.rejects(() => veo.generate(spec, { dryRun: false }),
      /GOOGLE_API_KEY/, 'live mode without env must refuse');
  }

  console.log(`provider-interface: OK (${providers.length} generation + ${renderProviders.length} render providers)`);
}

main().catch((err) => {
  console.error(err && err.stack || err);
  process.exit(1);
});
