// Turns PNG screenshots of one size into an animated GIF, using Node only.
const zlib = require("zlib");

/** Reads an 8-bit RGB or RGBA PNG, as Chrome writes them. Returns packed 0xRRGGBB pixels. */
function readPng(file) {
  const idat = [];
  let width, height, channels;
  for (let at = 8; at < file.length; ) {
    const size = file.readUInt32BE(at);
    const type = file.toString("latin1", at + 4, at + 8);
    const data = file.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[data[9]];
      if (data[8] !== 8 || !channels || data[12]) throw new Error("Unsupported PNG format");
    } else if (type === "IDAT") idat.push(data);
    at += size + 12;
  }

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = new Uint32Array(width * height);
  let above = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const row = raw.subarray(start + 1, start + 1 + stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0;
      const b = above[i];
      const c = i >= channels ? above[i - channels] : 0;
      if (filter === 1) row[i] += a;
      else if (filter === 2) row[i] += b;
      else if (filter === 3) row[i] += (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        row[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
    }
    for (let x = 0; x < width; x++) {
      const i = x * channels;
      pixels[y * width + x] = (row[i] << 16) | (row[i + 1] << 8) | row[i + 2];
    }
    above = row;
  }
  return { width, height, pixels };
}

const channelsOf = (c) => [c >> 16, (c >> 8) & 255, c & 255];

/** Median cut: at most `size` colours that cover every colour in the frames. */
function buildPalette(frames, size) {
  const counts = new Map();
  for (const { pixels } of frames) for (const c of pixels) counts.set(c, (counts.get(c) || 0) + 1);

  const measure = (colors) => {
    let best = { spread: -1, channel: 0 };
    for (let ch = 0; ch < 3; ch++) {
      let lo = 255;
      let hi = 0;
      for (const [c] of colors) {
        const v = channelsOf(c)[ch];
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (hi - lo > best.spread) best = { spread: hi - lo, channel: ch };
    }
    return { colors, ...best };
  };

  const boxes = [measure([...counts])];
  while (boxes.length < size) {
    boxes.sort((a, b) => b.spread - a.spread);
    if (boxes[0].spread <= 0) break;
    const { colors, channel } = boxes.shift();
    colors.sort((a, b) => channelsOf(a[0])[channel] - channelsOf(b[0])[channel]);
    const half = colors.length >> 1;
    boxes.push(measure(colors.slice(0, half)), measure(colors.slice(half)));
  }

  const index = new Map();
  // The most used colour stands for its box, so flat backgrounds keep their exact colour.
  const palette = boxes.map(({ colors }, i) => {
    let top = colors[0];
    for (const entry of colors) {
      index.set(entry[0], i);
      if (entry[1] > top[1]) top = entry;
    }
    return top[0];
  });
  return { palette, index };
}

function lzw(indices) {
  const out = [];
  let bits = 0;
  let held = 0;
  let width = 9;
  const emit = (code) => {
    held |= code << bits;
    bits += width;
    while (bits >= 8) {
      out.push(held & 255);
      held >>>= 8;
      bits -= 8;
    }
  };
  const CLEAR = 256;
  let table = new Map();
  let next = 258;
  emit(CLEAR);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const key = (prefix << 8) | indices[i];
    const known = table.get(key);
    if (known !== undefined) {
      prefix = known;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(CLEAR);
      table = new Map();
      next = 258;
      width = 9;
    } else {
      if (next === 1 << width) width++;
      table.set(key, next++);
    }
    prefix = indices[i];
  }
  emit(prefix);
  emit(257);
  if (bits) out.push(held & 255);

  const blocks = [Buffer.from([8])];
  for (let i = 0; i < out.length; i += 255) {
    const part = out.slice(i, i + 255);
    blocks.push(Buffer.from([part.length, ...part]));
  }
  blocks.push(Buffer.from([0]));
  return Buffer.concat(blocks);
}

const u16 = (...values) => Buffer.from(values.flatMap((v) => [v & 255, v >> 8]));

/** pngs: PNG files as buffers. delays: how long each one stays, in milliseconds. Loops forever. */
function encodeGif(pngs, delays) {
  const frames = pngs.map(readPng);
  const { width, height } = frames[0];
  if (frames.some((f) => f.width !== width || f.height !== height)) throw new Error("Frames differ in size");

  const CLEAR_PIXEL = 255;
  const { palette, index } = buildPalette(frames, 255);
  const table = Buffer.alloc(256 * 3);
  palette.forEach((c, i) => table.set(channelsOf(c), i * 3));

  const parts = [
    Buffer.from("GIF89a"),
    u16(width, height),
    Buffer.from([0xf7, 0, 0]),
    table,
    Buffer.from([0x21, 0xff, 11]),
    Buffer.from("NETSCAPE2.0"),
    Buffer.from([3, 1, 0, 0, 0]),
  ];

  let shown = null;
  frames.forEach(({ pixels }, n) => {
    const now = Uint8Array.from(pixels, (c) => index.get(c));
    // Store only the area that changed, and leave the rest of it transparent.
    let [left, top, right, bottom] = shown ? [width, height, -1, -1] : [0, 0, width - 1, height - 1];
    if (shown) {
      for (let i = 0; i < now.length; i++) {
        if (now[i] === shown[i]) continue;
        const x = i % width;
        const y = (i - x) / width;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      if (right < 0) left = top = right = bottom = 0;
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    const area = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (top + y) * width + left + x;
        area[y * w + x] = shown && now[i] === shown[i] ? CLEAR_PIXEL : now[i];
      }
    }
    parts.push(
      Buffer.from([0x21, 0xf9, 4, 0b101]),
      u16(Math.round(delays[n] / 10)),
      Buffer.from([CLEAR_PIXEL, 0, 0x2c]),
      u16(left, top, w, h),
      Buffer.from([0]),
      lzw(area)
    );
    shown = now;
  });
  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}

module.exports = { encodeGif };
