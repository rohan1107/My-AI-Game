// Run with Node 20+, FFmpeg and ffprobe. See docs/reference.md.
import { spawn, execFileSync } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

const require = createRequire(new URL('../.analysis/package.json', import.meta.url));
function binary(name) {
  if (process.env[name.toUpperCase()]) return process.env[name.toUpperCase()];
  try {
    return require('@' + name + '-installer/' + name).path;
  } catch {
    return name;
  }
}

const [, , video, output = 'docs/frames.csv.gz'] = process.argv;
if (!video) throw Error('Usage: node scripts/analyze-reference.mjs <video.mp4> [frames.csv.gz]');
const metadata = JSON.parse(execFileSync(binary('ffprobe'), [
  '-v', 'error', '-select_streams', 'v:0', '-show_entries',
  'stream=width,height,nb_frames,duration:packet=pts_time', '-of', 'json', video
], { maxBuffer: 16 * 1024 * 1024 }));
const stream = metadata.streams[0];
const times = metadata.packets.map(p => Number(p.pts_time)).sort((a, b) => a - b);
if (+stream.nb_frames !== times.length ||
    times.some((t, i) => !Number.isFinite(t) || Math.abs(t - i / 60) > 1e-6)) {
  throw Error('Expected a 60 fps video beginning at zero with one packet per frame.');
}
console.log(stream);

const W = 128, H = 72, N = W * H;
const decoder = spawn(binary('ffmpeg'), [
  '-v', 'error', '-nostdin', '-i', video, '-map', '0:v:0', '-vsync', '0',
  '-vf', 'scale=128:72:flags=bilinear:in_color_matrix=bt709,format=rgb24',
  '-f', 'rawvideo', 'pipe:1'
], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
const status = new Promise((resolve, reject) => {
  decoder.on('error', reject);
  decoder.on('close', resolve);
});

// Estimate the dominant image translation in the last 100 ms. Use the same
// sample patch for each candidate. Ignore HUD margins and prefer zero on ties.
function shift(now, past) {
  let best = Infinity, dx = 0, dy = 0, zero;
  for (let y = -4; y <= 4; y++) {
    for (let x = -7; x <= 7; x++) {
      const offset = W * y + x;
      let sum = 0;
      for (let j = 8; j < H - 8; j += 4) {
        for (let k = W * j + 12; k < W * j + W - 12; k += 4) {
          sum += Math.abs(now[k + offset] - past[k]);
        }
      }
      if (offset === 0) zero = sum;
      if (sum < best || (sum === best && x * x + y * y < dx * dx + dy * dy)) {
        best = sum; dx = x; dy = y;
      }
    }
  }
  return [dx, dy, zero ? (1 - best / zero) * 100 : 0];
}

const luma = Array.from({ length: 7 }, () => new Uint8Array(N));
const rgb = Buffer.alloc(N * 3);
const fixed = n => n.toFixed(2);
function measure(i) {
  const current = luma[i % 7], previous = luma[(i + 6) % 7], past = luma[(i + 1) % 7];
  let r = 0, g = 0, b = 0, chroma = 0, sum = 0, square = 0, dark = 0, light = 0;
  let top = 0, bottom = 0, delta = 0, delta6 = 0;
  for (let j = 0; j < N; j++) {
    const R = rgb[3 * j], G = rgb[3 * j + 1], B = rgb[3 * j + 2];
    r += R; g += G; b += B;
    chroma += Math.max(R, G, B) - Math.min(R, G, B);
    const y = Math.round(0.2126 * R + 0.7152 * G + 0.0722 * B);
    current[j] = y;
    sum += y; square += y * y;
    if (y < 32) dark++;
    if (y > 223) light++;
    if (j < N / 3) top += y;
    if (j >= 2 * N / 3) bottom += y;
    delta += Math.abs(y - previous[j]);
    delta6 += Math.abs(y - past[j]);
  }
  const levels = [r / N, g / N, b / N, chroma / N, sum / N,
    Math.sqrt(square / N - (sum / N) ** 2), 100 * dark / N, 100 * light / N,
    top * 3 / N, bottom * 3 / N].map(fixed);
  const [dx, dy, gain] = i >= 6 ? shift(current, past) : [];
  return [i, times[i].toFixed(6), ...levels, i ? fixed(delta / N) : '',
    i >= 6 ? fixed(delta6 / N) : '', dx, dy, i >= 6 ? fixed(gain) : ''].join(',') + '\n';
}

async function* rows() {
  yield 'frame,seconds,r,g,b,chroma,luma,contrast,dark_pct,light_pct,top,bottom,delta1,delta6,dx6,dy6,gain_pct\n';
  let offset = 0, index = 0;
  for await (const chunk of decoder.stdout) {
    let start = 0;
    while (start < chunk.length) {
      const count = chunk.copy(rgb, offset, start);
      start += count;
      offset += count;
      if (offset === rgb.length) {
        yield measure(index++);
        offset = 0;
        if (index % 6000 === 0) console.log(index, '/', times.length);
      }
    }
  }
  if ((await status) !== 0 || offset || index !== times.length) {
    throw Error('Decode failed or frame count mismatch. Discard this output.');
  }
  console.log('Checked every packet timestamp and decoded ' + index + ' frames.');
}

mkdirSync('docs', { recursive: true });
await pipeline(rows(), createGzip({ level: 9 }), createWriteStream(output));
