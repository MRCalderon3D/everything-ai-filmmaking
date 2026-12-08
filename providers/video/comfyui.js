'use strict';
/**
 * ComfyUI video provider (self-hosted): Wan 2.2 image-to-video 14B running
 * on a local ComfyUI. No API key and no per-clip cost; the GPU is yours.
 *
 * Keyframe-conditioned (capabilities.referencesVia = 'keyframes'): Wan 2.2
 * I2V takes no separate reference images. Identity, wardrobe, set geometry
 * and look ride in the approved start keyframe (and the optional end
 * keyframe), which /generate-keyframes produced from the shot's reference
 * plan. The package's references are kept as provenance and are not sent.
 * A start_frame is therefore required for a live run; with an end_frame the
 * graph switches to first-last-frame conditioning.
 *
 * The graph mirrors ComfyUI's own "Wan 2.2 14B Image to Video" template:
 * high-noise and low-noise experts in two KSamplerAdvanced passes. By
 * default the LightX2V 4-step LoRAs are applied (4 steps, cfg 1); pass
 * options.fast = false for the full 20-step schedule (cfg 3.5). Model file
 * names are configuration: override any of them with options.files, or pass
 * a complete API-format graph with options.workflow.
 *
 * COMFYUI_HOST is a host:port (e.g. 127.0.0.1:8188), not a secret, but is
 * required before live runs. Live mode uploads the keyframes to ComfyUI's
 * input folder (POST /upload/image), queues the graph (POST /prompt), polls
 * /history and downloads the clip from /view. The clip is returned as
 * base64 on the record's non-persisted `_media` field; generate-assets.js
 * writes the file.
 */

const fs = require('fs');
const path = require('path');
const {
  assertEnv, checkCapabilities, makeRecord, markSucceeded, markFailed,
  hashObject, fetchJson, pollUntil, packageParams, refId,
} = require('../lib/common');

const DEFAULT_MODEL = 'wan2.2-i2v-a14b';
const FPS = 16;

const DEFAULT_FILES = {
  high: 'wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
  low: 'wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
  loraHigh: 'wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
  loraLow: 'wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
  textEncoder: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
  vae: 'wan_2.1_vae.safetensors',
};

/** Resolution labels -> [width, height] per aspect; Wan needs multiples of 16. */
const SIZES = {
  '480p': { '16:9': [832, 480], '9:16': [480, 832], '1:1': [640, 640] },
  '720p': { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [960, 960] },
};

const DEFAULT_NEGATIVE = 'oversaturated colors, overexposed, static frame, blurry details, subtitles, ' +
  'watermark, worst quality, low quality, JPEG artifacts, deformed hands, extra fingers, ' +
  'deformed face, morphing, flicker, cluttered background, walking backwards';

const MIME_BY_EXT = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
};
const VIDEO_EXT = /\.(mp4|webm|mov|mkv|gif)$/i;

/**
 * Wan 2.2 renders at its trained tiers only (480p, 720p). A label picks the
 * tier; a WIDTHxHEIGHT value is the project's *delivery* size (compile-prompts
 * copies project.resolution), so it maps to the nearest tier — short side
 * >= 600 px -> 720p, else 480p — and the clip is upscaled to delivery in post.
 * options.resolution overrides both (e.g. '480p' for fast drafts).
 */
function resolveTier(params, override) {
  const res = String(override || params.resolution || '480p').toLowerCase();
  if (SIZES[res]) return res;
  const explicit = res.match(/^(\d+)x(\d+)$/);
  if (explicit) return Math.min(Number(explicit[1]), Number(explicit[2])) >= 600 ? '720p' : '480p';
  throw new Error(`comfyui: unsupported resolution "${override || params.resolution}" (use 480p, 720p, or WIDTHxHEIGHT)`);
}

function resolveSize(params, override) {
  return SIZES[resolveTier(params, override)][params.aspect_ratio || '16:9'];
}

/** Wan frame counts are 4n+1 at 16 fps (5 s -> 81 frames). */
function frameCount(durationSeconds) {
  const seconds = durationSeconds || 5;
  return Math.max(5, 4 * Math.round((seconds * FPS) / 4) + 1);
}

function uploadName(pkg, role, imagePath) {
  const ext = (path.extname(String(imagePath || '')) || '.png').toLowerCase();
  const scope = String(pkg.id || pkg.shot || 'eaf').replace(/[^A-Za-z0-9_-]+/g, '_');
  return `eaf_${scope}_${role}${MIME_BY_EXT[ext] ? ext : '.png'}`;
}

/** The Wan 2.2 I2V (or first-last-frame) API graph. Pure. */
function defaultWorkflow(pkg, { width, height, length, seed, fast, files, startName, endName }) {
  const steps = fast ? 4 : 20;
  const cfg = fast ? 1 : 3.5;
  const split = steps / 2;
  const highModel = fast ? ['8', 0] : ['6', 0];
  const lowModel = fast ? ['9', 0] : ['7', 0];
  const g = {
    1: { class_type: 'LoadImage', inputs: { image: startName } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: files.textEncoder, type: 'wan', device: 'default' } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: pkg.prompt || '', clip: ['2', 0] } },
    4: { class_type: 'CLIPTextEncode', inputs: { text: pkg.negative_prompt || DEFAULT_NEGATIVE, clip: ['2', 0] } },
    5: { class_type: 'VAELoader', inputs: { vae_name: files.vae } },
    6: { class_type: 'UNETLoader', inputs: { unet_name: files.high, weight_dtype: 'default' } },
    7: { class_type: 'UNETLoader', inputs: { unet_name: files.low, weight_dtype: 'default' } },
    10: { class_type: 'ModelSamplingSD3', inputs: { model: highModel, shift: 5.0 } },
    11: { class_type: 'ModelSamplingSD3', inputs: { model: lowModel, shift: 5.0 } },
    13: {
      class_type: 'KSamplerAdvanced',
      inputs: {
        model: ['10', 0], add_noise: 'enable', noise_seed: seed, steps, cfg,
        sampler_name: 'euler', scheduler: 'simple',
        positive: ['12', 0], negative: ['12', 1], latent_image: ['12', 2],
        start_at_step: 0, end_at_step: split, return_with_leftover_noise: 'enable',
      },
    },
    14: {
      class_type: 'KSamplerAdvanced',
      inputs: {
        model: ['11', 0], add_noise: 'disable', noise_seed: 0, steps, cfg,
        sampler_name: 'euler', scheduler: 'simple',
        positive: ['12', 0], negative: ['12', 1], latent_image: ['13', 0],
        start_at_step: split, end_at_step: 10000, return_with_leftover_noise: 'disable',
      },
    },
    15: { class_type: 'VAEDecode', inputs: { samples: ['14', 0], vae: ['5', 0] } },
    16: { class_type: 'CreateVideo', inputs: { images: ['15', 0], fps: FPS } },
    17: {
      class_type: 'SaveVideo',
      inputs: { video: ['16', 0], filename_prefix: `video/${pkg.shot || pkg.asset || 'eaf'}`, format: 'auto', codec: 'auto' },
    },
  };
  if (fast) {
    g[8] = { class_type: 'LoraLoaderModelOnly', inputs: { model: ['6', 0], lora_name: files.loraHigh, strength_model: 1.0 } };
    g[9] = { class_type: 'LoraLoaderModelOnly', inputs: { model: ['7', 0], lora_name: files.loraLow, strength_model: 1.0 } };
  }
  const conditioning = {
    positive: ['3', 0], negative: ['4', 0], vae: ['5', 0],
    width, height, length, batch_size: 1, start_image: ['1', 0],
  };
  if (endName) {
    g[18] = { class_type: 'LoadImage', inputs: { image: endName } };
    g[12] = { class_type: 'WanFirstLastFrameToVideo', inputs: Object.assign(conditioning, { end_image: ['18', 0] }) };
  } else {
    g[12] = { class_type: 'WanImageToVideo', inputs: conditioning };
  }
  return g;
}

/** Find a keyframe on disk: as given (cwd-relative), else under the production root. */
function locateFrame(p, outDir) {
  const candidates = [path.resolve(String(p))];
  if (outDir) candidates.push(path.resolve(outDir, '..', '..', String(p)));
  return candidates.find((f) => fs.existsSync(f)) || null;
}

const provider = {
  id: 'comfyui',
  kind: 'video',
  label: 'ComfyUI Wan 2.2 image-to-video (self-hosted)',
  env: ['COMFYUI_HOST'],
  capabilities: {
    maxDurationSeconds: 5,
    referenceImages: 0,
    referencesVia: 'keyframes',
    startEndFrames: true,
    aspectRatios: ['16:9', '9:16', '1:1'],
    audio: false,
  },

  /** prompt-package -> ComfyUI /prompt request spec. Pure, no I/O. */
  compile(promptPackage, options = {}) {
    checkCapabilities(promptPackage, provider.capabilities, provider.id);
    const model = options.model || (promptPackage.model !== 'pending' && promptPackage.model) || DEFAULT_MODEL;
    const params = packageParams(promptPackage);
    const [width, height] = resolveSize(params, options.resolution);
    const length = frameCount(params.duration_seconds);
    const pkgHash = hashObject(promptPackage);
    const seed = Number.isInteger(params.seed) ? params.seed : parseInt(pkgHash.slice(0, 8), 16);
    const fast = options.fast !== false;
    const files = Object.assign({}, DEFAULT_FILES, options.files || {});
    const startName = uploadName(promptPackage, 'start', promptPackage.start_frame);
    const endName = promptPackage.end_frame ? uploadName(promptPackage, 'end', promptPackage.end_frame) : null;
    const workflow = options.workflow ||
      defaultWorkflow(promptPackage, { width, height, length, seed, fast, files, startName, endName });
    const refs = Array.isArray(promptPackage.references) ? promptPackage.references : [];
    const uploads = [{ role: 'start_frame', node: '1', path: promptPackage.start_frame || null, name: startName }];
    if (endName) uploads.push({ role: 'end_frame', node: '18', path: promptPackage.end_frame, name: endName });
    return {
      provider: provider.id,
      kind: provider.kind,
      model,
      // Host is resolved from COMFYUI_HOST at generate() time; keep the
      // request spec host-independent so it is portable between machines.
      endpoint: '/prompt',
      method: 'POST',
      body: { prompt: workflow },
      meta: {
        shot_id: promptPackage.shot || null,
        asset_id: promptPackage.asset || null,
        prompt_package_id: promptPackage.id || null,
        prompt_package_hash: pkgHash,
        // Provenance only: these conditioned the keyframes, not this request.
        references_used: refs.map(refId),
        uploads,
        seed,
        mode: endName ? 'first_last_frame' : 'image_to_video',
        width,
        height,
        frames: length,
        fps: FPS,
        steps: fast ? 4 : 20,
      },
    };
  },

  async generate(requestSpec, { dryRun = true, outDir, timeoutMs = 45 * 60 * 1000, pollIntervalMs = 3000 } = {}) {
    const meta = requestSpec.meta || {};
    const shape = `${meta.mode || 'image_to_video'} ${meta.width}x${meta.height}, ` +
      `${meta.frames} frames @ ${meta.fps} fps, ${meta.steps} steps, seed ${meta.seed}`;
    if (dryRun) {
      return makeRecord(requestSpec, {
        seed: meta.seed,
        notes: `Dry run: no network call (${shape}). Re-run with --live with COMFYUI_HOST set ` +
          'and ComfyUI running; the start keyframe must exist on disk.',
      });
    }
    assertEnv(provider.env);
    const host = process.env.COMFYUI_HOST.replace(/\/$/, '');
    const base = host.startsWith('http') ? host : `http://${host}`;
    const record = makeRecord(requestSpec, { status: 'pending', seed: meta.seed, notes: shape });
    try {
      const body = JSON.parse(JSON.stringify(requestSpec.body));
      for (const up of meta.uploads || []) {
        if (!up.path) {
          throw new Error(`${up.role} is missing — Wan 2.2 image-to-video needs an approved start keyframe; run /generate-keyframes first`);
        }
        const file = locateFrame(up.path, outDir);
        if (!file) throw new Error(`${up.role} file not found: ${up.path}`);
        const form = new FormData();
        const mime = MIME_BY_EXT[path.extname(file).toLowerCase()] || 'image/png';
        form.append('image', new Blob([fs.readFileSync(file)], { type: mime }), up.name);
        form.append('type', 'input');
        form.append('overwrite', 'true');
        const stored = await fetchJson(`${base}/upload/image`, { method: 'POST', body: form });
        const name = stored && stored.name ? stored.name : up.name;
        const ref = stored && stored.subfolder ? `${stored.subfolder}/${name}` : name;
        if (body.prompt[up.node] && body.prompt[up.node].inputs) body.prompt[up.node].inputs.image = ref;
      }

      const queued = await fetchJson(`${base}${requestSpec.endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (queued && queued.node_errors && Object.keys(queued.node_errors).length) {
        throw new Error(`ComfyUI rejected the graph: ${JSON.stringify(queued.node_errors).slice(0, 300)}`);
      }
      const promptId = queued.prompt_id;
      const entry = await pollUntil(async () => {
        const h = await fetchJson(`${base}/history/${promptId}`);
        return h && h[promptId] ? h[promptId] : null;
      }, { intervalMs: pollIntervalMs, timeoutMs });

      const status = entry.status || {};
      if (status.status_str === 'error') {
        const failure = (status.messages || []).find((m) => m[0] === 'execution_error');
        const detail = failure && failure[1] ? `${failure[1].node_type || ''}: ${failure[1].exception_message || ''}`.trim() : 'execution error';
        throw new Error(`ComfyUI execution failed — ${String(detail).slice(0, 300)}`);
      }

      const outputs = [];
      for (const node of Object.values(entry.outputs || {})) {
        for (const key of ['images', 'gifs', 'videos']) {
          for (const item of node[key] || []) {
            if (item && item.filename && VIDEO_EXT.test(item.filename)) outputs.push(item);
          }
        }
      }
      record._media = [];
      for (const [i, item] of outputs.entries()) {
        const url = `${base}/view?filename=${encodeURIComponent(item.filename)}` +
          `&subfolder=${encodeURIComponent(item.subfolder || '')}&type=${encodeURIComponent(item.type || 'output')}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${item.filename} from ComfyUI`);
        const ext = path.extname(item.filename).slice(1).toLowerCase();
        record._media.push({
          data_base64: Buffer.from(await res.arrayBuffer()).toString('base64'),
          format: ext,
          suggested_name: `${record.id}${outputs.length > 1 ? `_${i + 1}` : ''}.${ext}`,
        });
      }
      markSucceeded(record, `ComfyUI Wan 2.2 produced ${record._media.length} clip(s)`,
        record._media.map((m) => m.suggested_name), promptId);
    } catch (err) {
      delete record._media;
      markFailed(record, err);
    }
    return record;
  },
};

module.exports = provider;
