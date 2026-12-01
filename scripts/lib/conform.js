'use strict';
/** ffmpeg arguments for conforming rendered frames plus the mix into master and delivery files. */

const path = require('path');

const FRAME_RE = /_(\d{4,})\.(png|exr)$/i;

/**
 * Collect rendered frames from several directories into one list ordered by
 * frame number. Throws when two files claim the same frame.
 * listDir(dir) -> file names. Returns [{ frame, path }].
 */
function gatherFrames(dirs, listDir) {
  const seen = new Map();
  for (const dir of dirs) {
    for (const name of listDir(dir)) {
      const m = FRAME_RE.exec(name);
      if (!m) continue;
      const frame = parseInt(m[1], 10);
      if (seen.has(frame)) throw new Error(`frame ${frame} appears twice: ${seen.get(frame)} and ${path.join(dir, name)}`);
      seen.set(frame, path.join(dir, name));
    }
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([frame, p]) => ({ frame, path: p }));
}

function fadeFilter(fps, totalFrames, fadeOutFrames) {
  if (!fadeOutFrames) return null;
  const st = (totalFrames - fadeOutFrames) / fps;
  const d = fadeOutFrames / fps;
  return `fade=t=out:st=${+st.toFixed(4)}:d=${+d.toFixed(4)}`;
}

/** kind: master (ProRes 422 HQ + PCM 24-bit .mov) or delivery (H.264 CRF 14 + AAC 320k .mp4). */
function ffmpegConformArgs({ framesPattern, fps, audio, out, kind, fadeOutFrames = 0, totalFrames, startNumber = 1 }) {
  if (kind !== 'master' && kind !== 'delivery') throw new Error('kind must be master or delivery');
  const args = ['-y', '-framerate', String(fps), '-start_number', String(startNumber), '-i', framesPattern];
  if (audio) args.push('-i', audio, '-map', '0:v:0', '-map', '1:a:0');
  const filters = [];
  if (kind === 'delivery') filters.push('scale=out_color_matrix=bt709:out_range=tv');
  const fade = fadeFilter(fps, totalFrames, fadeOutFrames);
  if (fade) filters.push(fade);
  if (filters.length) args.push('-vf', filters.join(','));
  if (kind === 'master') {
    args.push('-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-vendor', 'apl0');
    if (audio) args.push('-c:a', 'pcm_s24le');
  } else {
    args.push('-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709');
    if (audio) args.push('-c:a', 'aac', '-b:a', '320k');
    args.push('-movflags', '+faststart');
  }
  args.push('-r', String(fps), '-shortest', out);
  return args;
}

module.exports = { ffmpegConformArgs, gatherFrames, fadeFilter };
