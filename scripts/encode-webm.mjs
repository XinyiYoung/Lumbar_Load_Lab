import { createRequire } from 'node:module';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require(process.env.LUMBAR_SHARP_MODULE || 'sharp');
const [directory, output, rate = '15'] = process.argv.slice(2);
const fps = Number(rate);
if (!directory || !output || !Number.isInteger(fps) || fps < 1 || fps > 60) {
  throw Error('Usage: node scripts/encode-webm.mjs FRAME_DIR OUTPUT.webm [FPS]');
}

function unsigned(value) {
  const bytes = Math.max(1, Math.ceil(Math.log2(value + 1) / 8));
  const data = Buffer.alloc(bytes);
  data.writeUIntBE(value, 0, bytes);
  return data;
}

function vInt(value) {
  let bytes = 1;
  while (value >= (2 ** (7 * bytes)) - 1) bytes++;
  const data = Buffer.alloc(bytes);
  data.writeUIntBE(value, 0, bytes);
  data[0] |= 1 << (8 - bytes);
  return data;
}

function element(id, data) {
  const payload = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
  return Buffer.concat([Buffer.from(id, 'hex'), vInt(payload.length), payload]);
}
const integer = (id, value) => element(id, unsigned(value));

function extractVP8(webp) {
  for (let offset = 12; offset + 8 <= webp.length;) {
    const length = webp.readUInt32LE(offset + 4);
    if (webp.toString('ascii', offset, offset + 4) === 'VP8 ') {
      const frame = webp.subarray(offset + 8, offset + 8 + length);
      if ((frame[0] & 1) || frame.toString('hex', 3, 6) !== '9d012a') throw Error('Expected a VP8 keyframe.');
      return frame;
    }
    offset += 8 + length + (length % 2);
  }
  throw Error('Expected a lossy WebP image containing a VP8 frame.');
}

const files = (await readdir(directory)).filter(name => /^frame-\d+\.png$/.test(name)).sort();
if (!files.length) throw Error('No PNG frames found.');
const first = await sharp(await readFile(join(directory, files[0]))).metadata();
const duration = Buffer.alloc(8);
duration.writeDoubleBE(files.length * 1000 / fps);
const info = element('1549A966', [
  integer('2AD7B1', 1_000_000), element('4489', duration),
  element('4D80', 'Lumbar Load Lab'), element('5741', 'Lumbar Load Lab')
]);
const track = element('1654AE6B', [
  element('AE', [
    integer('D7', 1), integer('73C5', 1), integer('83', 1), integer('9C', 0),
    integer('23E383', Math.round(1e9 / fps)), element('86', 'V_VP8'),
    element('E0', [integer('B0', first.width), integer('BA', first.height)])
  ])
]);
const header = element('1A45DFA3', [
  integer('4286', 1), integer('42F7', 1), integer('42F2', 4), integer('42F3', 8),
  element('4282', 'webm'), integer('4287', 2), integer('4285', 2)
]);
const clusters = [];
const cuePoints = [];
let offset = info.length + track.length;
const clusterSize = fps * 2;
for (let index = 0; index < files.length; index += clusterSize) {
  const baseTime = Math.round(index * 1000 / fps);
  const pending = files.slice(index, index + clusterSize).map(async (file, frameIndex) => {
    const frame = extractVP8(await sharp(join(directory, file)).flatten().webp({ quality: 72 }).toBuffer());
    const block = Buffer.alloc(4);
    block[0] = 0x81; // Track 1, represented as an EBML variable-length integer.
    block.writeInt16BE(Math.round((index + frameIndex) * 1000 / fps) - baseTime, 1);
    block[3] = 0x80; // Each frame can be decoded independently.
    return element('A3', [block, frame]);
  });
  const cluster = element('1F43B675', [integer('E7', baseTime), ...await Promise.all(pending)]);
  clusters.push(cluster);
  cuePoints.push(element('BB', [
    integer('B3', baseTime),
    element('B7', [integer('F7', 1), integer('F1', offset)])
  ]));
  offset += cluster.length;
}
const segment = element('18538067', [info, track, ...clusters, element('1C53BB6B', cuePoints)]);
await writeFile(output, Buffer.concat([header, segment]), { flag: 'wx' });
console.log(`Wrote ${files.length} frames · ${first.width}×${first.height} · ${files.length / fps} seconds`);
