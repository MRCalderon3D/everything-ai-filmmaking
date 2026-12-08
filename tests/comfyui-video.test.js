'use strict';
/**
 * comfyui video provider (local Wan 2.2 I2V): graph shape, keyframe
 * conditioning, reference provenance, dry-run records, and a full live run
 * against a mocked ComfyUI (upload -> prompt -> history -> view).
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const yaml = require('../scripts/lib/yaml');
const schemaLib = require('../scripts/lib/schema');
const comfy = require('../providers/video/comfyui');
const { buildPromptPackage } = require('../scripts/compile-prompts');
const { buildPlanDocument } = require('../scripts/build-reference-plan');

const recordSchema = require('../schemas/generation-record.schema.json');

function pkg(over = {}) {
  return Object.assign({
    id: 'PP_SH_004_002_COMFYUI',
    shot: 'SH_004_002',
    provider: 'comfyui',
    model: 'pending',
    prompt: 'She turns her head toward the window; slow push-in.',
    parameters: { aspect_ratio: '16:9', duration_seconds: 5 },
    references: [
      { asset_id: 'CHAR_MARA_FACE_MASTER_V03', role: 'facial_identity', image_path: 'references/a.png' },
      { asset_id: 'CHAR_MARA_WARD_01_V02', role: 'wardrobe', image_path: 'references/b.png' },
      { asset_id: 'LOC_DINER_ANGLE_045_V01', role: 'spatial_geometry', image_path: 'references/c.png' },
      { asset_id: 'PROP_LOCKET_MASTER_V01', role: 'prop_consistency', image_path: 'references/d.png' },
    ],
    start_frame: 'generations/SH_004_002/start.png',
    end_frame: null,
    status: 'compiled',
  }, over);
}

const byClass = (graph, cls) => Object.entries(graph).filter(([, n]) => n.class_type === cls);

async function main() {
  // --- compile: image-to-video graph ---------------------------------------
  const spec = comfy.compile(pkg());
  const g = spec.body.prompt;
  assert.strictEqual(spec.endpoint, '/prompt');
  assert.strictEqual(spec.model, 'wan2.2-i2v-a14b');
  assert.strictEqual(byClass(g, 'WanImageToVideo').length, 1, 'single start frame -> WanImageToVideo');
  assert.strictEqual(byClass(g, 'WanFirstLastFrameToVideo').length, 0);
  const i2v = byClass(g, 'WanImageToVideo')[0][1].inputs;
  assert.deepStrictEqual([i2v.width, i2v.height, i2v.length], [832, 480, 81], '5 s @ 16 fps = 81 frames at 480p 16:9');
  assert.strictEqual(byClass(g, 'UNETLoader').length, 2, 'high- and low-noise experts');
  assert.strictEqual(byClass(g, 'LoraLoaderModelOnly').length, 2, '4-step LoRAs by default');
  const samplers = byClass(g, 'KSamplerAdvanced').map(([, n]) => n.inputs);
  assert.deepStrictEqual(samplers.map((s) => [s.steps, s.cfg, s.start_at_step]), [[4, 1, 0], [4, 1, 2]]);
  assert.strictEqual(g[1].class_type, 'LoadImage');
  assert.strictEqual(g[1].inputs.image, 'eaf_PP_SH_004_002_COMFYUI_start.png');

  // references are provenance only: recorded, never sent
  assert.strictEqual(spec.meta.references_used.length, 4, 'all references kept for provenance');
  assert.ok(!JSON.stringify(spec.body).includes('references/'), 'reference images must not be in the request');
  assert.deepStrictEqual(spec.meta.uploads.map((u) => u.role), ['start_frame']);

  // deterministic seed from the package; explicit seed wins
  assert.strictEqual(comfy.compile(pkg()).meta.seed, spec.meta.seed, 'seed is deterministic');
  const seeded = comfy.compile(pkg({ parameters: { aspect_ratio: '16:9', duration_seconds: 5, seed: 7 } }));
  assert.strictEqual(seeded.meta.seed, 7);
  assert.strictEqual(byClass(seeded.body.prompt, 'KSamplerAdvanced')[0][1].inputs.noise_seed, 7);

  // first-last-frame when an end keyframe exists
  const flf = comfy.compile(pkg({ end_frame: 'generations/SH_004_002/end.jpg' }));
  const flfNode = byClass(flf.body.prompt, 'WanFirstLastFrameToVideo');
  assert.strictEqual(flfNode.length, 1, 'end frame -> WanFirstLastFrameToVideo');
  assert.deepStrictEqual(flfNode[0][1].inputs.end_image, ['18', 0]);
  assert.strictEqual(flf.body.prompt[18].inputs.image, 'eaf_PP_SH_004_002_COMFYUI_end.jpg');
  assert.strictEqual(flf.meta.mode, 'first_last_frame');

  // sizes, durations, full schedule
  const vertical = comfy.compile(pkg({ parameters: { aspect_ratio: '9:16', duration_seconds: 3, resolution: '720p' } }));
  const vi = byClass(vertical.body.prompt, 'WanImageToVideo')[0][1].inputs;
  assert.deepStrictEqual([vi.width, vi.height, vi.length], [720, 1280, 49]);
  // WIDTHxHEIGHT is the delivery size (project.resolution): mapped to a Wan tier, never rendered raw
  const sizeOf = (s) => { const n = byClass(s.body.prompt, 'WanImageToVideo')[0][1].inputs; return [n.width, n.height]; };
  const hd = comfy.compile(pkg({ parameters: { aspect_ratio: '16:9', resolution: '1920x1080' } }));
  assert.deepStrictEqual(sizeOf(hd), [1280, 720], '1080p delivery renders at the 720p tier');
  const small = comfy.compile(pkg({ parameters: { aspect_ratio: '1:1', resolution: '540x540' } }));
  assert.deepStrictEqual(sizeOf(small), [640, 640], 'small delivery renders at the 480p tier');
  assert.deepStrictEqual(sizeOf(comfy.compile(pkg({ parameters: { aspect_ratio: '16:9', resolution: '1920x1080' } }),
    { resolution: '480p' })), [832, 480], 'options.resolution forces a draft tier');
  const full = comfy.compile(pkg(), { fast: false });
  assert.strictEqual(byClass(full.body.prompt, 'LoraLoaderModelOnly').length, 0);
  assert.deepStrictEqual(byClass(full.body.prompt, 'KSamplerAdvanced').map(([, n]) => [n.inputs.steps, n.inputs.cfg]),
    [[20, 3.5], [20, 3.5]]);
  const files = comfy.compile(pkg(), { files: { high: 'my_high.safetensors' } });
  assert.ok(byClass(files.body.prompt, 'UNETLoader').some(([, n]) => n.inputs.unet_name === 'my_high.safetensors'));

  // hard limits still apply
  assert.throws(() => comfy.compile(pkg({ parameters: { aspect_ratio: '4:3', duration_seconds: 5 } })), /aspect ratio/);
  assert.throws(() => comfy.compile(pkg({ parameters: { aspect_ratio: '16:9', duration_seconds: 8 } })), /exceeds/);
  assert.throws(() => comfy.compile(pkg({ parameters: { aspect_ratio: '16:9', resolution: '4k' } })), /resolution/);
  // a package compiled before keyframes exist still compiles (start_frame null)
  assert.strictEqual(comfy.compile(pkg({ start_frame: null })).meta.uploads[0].path, null);

  // --- compile-prompts + reference plan: no escalation, motion-first prompt -
  const shot = yaml.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'shot.yaml'), 'utf8'));
  const manifest = yaml.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'references-manifest.yaml'), 'utf8'));
  const veoCaps = require('../providers/video/veo').capabilities;
  const veoPlan = buildPlanDocument(shot, manifest, 'veo', veoCaps);
  assert.throws(() => buildPromptPackage(shot, veoPlan, manifest, 'veo', 'video', veoCaps),
    /does not fit the provider budget/, 'budgeted providers still escalate');
  const plan = buildPlanDocument(shot, manifest, 'comfyui', comfy.capabilities);
  const compiled = buildPromptPackage(shot, plan, manifest, 'comfyui', 'video', comfy.capabilities,
    { project: { lens_kit: null } });
  assert.strictEqual(compiled.references.length, plan.required.length + plan.optional.length,
    'every planned reference is carried as provenance');
  assert.doesNotThrow(() => comfy.compile(compiled), 'compiled package is accepted by the provider');
  assert.ok(!/\d+mm/.test(compiled.prompt), `keyframe-conditioned prompt carries no lens tokens: ${compiled.prompt}`);

  // --- dry run --------------------------------------------------------------
  spec.meta.record_id = 'GEN_SH_004_002_01';
  const dry = await comfy.generate(spec);
  assert.strictEqual(dry.status, 'dry_run');
  assert.strictEqual(dry.seed, spec.meta.seed);
  assert.strictEqual(dry.cost.amount, 0);
  const dcheck = schemaLib.validate(recordSchema, dry);
  assert.ok(dcheck.valid, `dry-run record violates schema: ${JSON.stringify(dcheck.errors.slice(0, 3))}`);

  // --- live: refuses without COMFYUI_HOST -----------------------------------
  const savedHost = process.env.COMFYUI_HOST;
  delete process.env.COMFYUI_HOST;
  await assert.rejects(() => comfy.generate(spec, { dryRun: false }), /COMFYUI_HOST/);

  // --- live against a mocked ComfyUI ----------------------------------------
  process.env.COMFYUI_HOST = '127.0.0.1:8188';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eaf-comfy-'));
  const realFetch = global.fetch;
  try {
    const prodRoot = path.join(tmp, 'production');
    const outDir = path.join(prodRoot, 'generations', 'SH_004_002');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'start.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const calls = [];
    let queuedGraph = null;
    let historyPolls = 0;
    let historyResult = 'success';
    const clip = Buffer.from('fake-mp4-bytes');
    global.fetch = async (url, opts = {}) => {
      calls.push(url.replace(/\?.*$/, ''));
      const json = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj) });
      if (url.endsWith('/upload/image')) {
        assert.ok(opts.body instanceof FormData, 'keyframes upload as multipart form data');
        assert.strictEqual(opts.body.get('overwrite'), 'true');
        return json({ name: opts.body.get('image').name, subfolder: '', type: 'input' });
      }
      if (url.endsWith('/prompt')) {
        queuedGraph = JSON.parse(opts.body).prompt;
        return json({ prompt_id: 'job-1', number: 1, node_errors: {} });
      }
      if (url.includes('/history/job-1')) {
        historyPolls++;
        if (historyPolls < 2) return json({});
        if (historyResult === 'error') {
          return json({ 'job-1': { status: { status_str: 'error', messages: [['execution_error', { node_type: 'KSamplerAdvanced', exception_message: 'CUDA out of memory' }]] }, outputs: {} } });
        }
        return json({ 'job-1': { status: { status_str: 'success' }, outputs: { 17: { images: [{ filename: 'SH_004_002_00001_.mp4', subfolder: 'video', type: 'output' }], animated: [true] } } } });
      }
      if (url.includes('/view?')) {
        assert.ok(url.includes('filename=SH_004_002_00001_.mp4') && url.includes('subfolder=video'));
        return { ok: true, status: 200, arrayBuffer: async () => clip };
      }
      throw new Error(`unexpected fetch ${url}`);
    };

    // the keyframe path is production-relative: resolved through outDir
    const live = await comfy.generate(spec, { dryRun: false, outDir, pollIntervalMs: 1 });
    assert.strictEqual(live.status, 'succeeded', `live run failed: ${live.response && live.response.error}`);
    assert.deepStrictEqual(calls, ['http://127.0.0.1:8188/upload/image', 'http://127.0.0.1:8188/prompt',
      'http://127.0.0.1:8188/history/job-1', 'http://127.0.0.1:8188/history/job-1', 'http://127.0.0.1:8188/view']);
    assert.strictEqual(queuedGraph[1].inputs.image, 'eaf_PP_SH_004_002_COMFYUI_start.png', 'graph points at the uploaded keyframe');
    assert.strictEqual(spec.body.prompt[1].inputs.image, 'eaf_PP_SH_004_002_COMFYUI_start.png', 'request spec is not mutated');
    assert.strictEqual(live.response.provider_job_id, 'job-1');
    assert.deepStrictEqual(live.media_files, ['GEN_SH_004_002_01.mp4']);
    assert.strictEqual(Buffer.from(live._media[0].data_base64, 'base64').toString(), 'fake-mp4-bytes');

    // execution errors surface the node and message
    historyPolls = 0;
    historyResult = 'error';
    const failed = await comfy.generate(spec, { dryRun: false, outDir, pollIntervalMs: 1 });
    assert.strictEqual(failed.status, 'failed');
    assert.ok(/CUDA out of memory/.test(failed.response.error), failed.response.error);
    assert.strictEqual(failed._media, undefined, 'failed records carry no media');

    // no start keyframe -> clear failure, nothing uploaded
    calls.length = 0;
    const noFrame = await comfy.generate(comfy.compile(pkg({ start_frame: null })), { dryRun: false, outDir, pollIntervalMs: 1 });
    assert.strictEqual(noFrame.status, 'failed');
    assert.ok(/generate-keyframes/.test(noFrame.response.error), noFrame.response.error);
    assert.deepStrictEqual(calls, [], 'no network call without a keyframe');

    // keyframe path that exists nowhere -> clear failure
    const missing = await comfy.generate(comfy.compile(pkg({ start_frame: 'generations/nope.png' })), { dryRun: false, outDir, pollIntervalMs: 1 });
    assert.ok(/not found: generations\/nope\.png/.test(missing.response.error), missing.response.error);
  } finally {
    global.fetch = realFetch;
    if (savedHost === undefined) delete process.env.COMFYUI_HOST;
    else process.env.COMFYUI_HOST = savedHost;
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log('comfyui-video: OK');
}

main().catch((err) => {
  console.error(err && err.stack || err);
  process.exit(1);
});
