// Turns any picture into a scene that createCuevasDelPino() can draw with the
// same process: the hand-traced map of the original (lands, tracks, buildings,
// woodland) is replaced by what can be read from the pixels.
//
//   const scene = await createScene(fileOrUrl);
//   createCuevasDelPino(canvas, { scene }).start();
//
// Everything runs in the browser; the picture is never sent anywhere.

const DEFAULT_AREA = 620 * 830;   // drawing size of the original piece, in px
const MAX_CONTOURS = 350;
const MAX_DETAILS = 160;

// fit: { width, height } box the analysis fits in, keeping the picture's proportions.
export async function createScene(source, { width = null, fit = null, colors = 8 } = {}) {
  const isBlob = source instanceof Blob;
  const url = isBlob ? URL.createObjectURL(source) : source;
  try {
    const image = new Image();
    if (!isBlob) image.crossOrigin = 'anonymous';
    image.src = url;
    await image.decode();
    const iw = image.naturalWidth, ih = image.naturalHeight;
    if (!iw || !ih) throw new Error('The picture has no size');
    const W = Math.max(40, Math.round(width ?? (fit
      ? Math.min(fit.width, fit.height * iw / ih)
      : Math.sqrt(DEFAULT_AREA * iw / ih))));
    const H = Math.max(40, Math.round(W * ih / iw));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';       // transparent pictures sit on white
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, W, H);
    return analyzePixels(ctx.getImageData(0, 0, W, H).data, W, H, colors);
  } finally {
    if (isBlob) URL.revokeObjectURL(url);
  }
}

// Pure function: RGBA pixels in, scene out.
export function analyzePixels(data, W, H, colors = 8) {
  const N = W * H;
  const channels = [0, 1, 2].map(c => {
    const out = new Float32Array(N);
    for (let k = 0; k < N; k++) out[k] = data[k * 4 + c];
    return out;
  });
  const fine = channels.map(c => blur(c, W, H, 1));
  const soft = fine.map(c => blur(blur(c, W, H, 2), W, H, 2));
  const light = luminance(fine), softLight = luminance(soft);

  const { cover, palettes, means } = findColors(soft, fine, softLight, N, colors);
  const canopy = findCanopy(soft, light, W, H);
  return {
    width: W, height: H,
    pixels: fine,                                  // colour of the picture, 3 planes
    cover,                                         // colour area of each pixel
    palettes,                                      // tones of each area
    tone: Float32Array.from(softLight, (l, k) =>   // light and shade within the area
      Math.min(1.5, Math.max(0.6, (l + 8) / (means[cover[k]] + 8)))),
    inkAlpha: means.map(l => 0.08 + 0.2 * Math.min(1, l / 170)),
    contours: findContours(soft, canopy, W, H),
    details: findDetails(cover, soft, canopy, W, H),
    canopy
  };
}

const luminance = ([r, g, b]) => Float32Array.from(r, (v, k) => 0.3 * v + 0.59 * g[k] + 0.11 * b[k]);

// Box blur of radius r, with running sums.
function blur(src, W, H, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
  const pass = (from, to, count, len, step, jump) => {
    for (let i = 0; i < count; i++) {
      const o = i * jump, at = j => from[o + Math.min(len - 1, Math.max(0, j)) * step];
      let sum = 0;
      for (let j = -r; j <= r; j++) sum += at(j);
      for (let j = 0; j < len; j++) {
        to[o + j * step] = sum / n;
        sum += at(j + r + 1) - at(j - r);
      }
    }
  };
  pass(src, tmp, H, W, 1, W);
  pass(tmp, out, W, H, W, 1);
  return out;
}

// ------------------------------------------------------------ colour areas

// k-means over a sample, with colour differences weighted above light ones.
// Centres start as far apart as possible, so small vivid areas are kept.
function findColors(soft, fine, light, N, wanted) {
  const [r, g, b] = soft;
  const feature = k => [light[k], (r[k] - b[k]) * 1.1, (g[k] - (r[k] + b[k]) / 2) * 1.5];
  const dist = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  const sample = [];
  for (let i = 0; i < 5000; i++) sample.push(feature(Math.floor((i * 0.6180339887498949 % 1) * N)));

  const centres = [[0, 1, 2].map(c => sample.reduce((a, p) => a + p[c], 0) / sample.length)];
  const nearest = sample.map(p => dist(p, centres[0]));
  while (centres.length < wanted) {
    let far = 0;
    for (let i = 1; i < sample.length; i++) if (nearest[i] > nearest[far]) far = i;
    if (nearest[far] < 30) break;              // a flat picture needs fewer colours
    centres.push(sample[far]);
    sample.forEach((p, i) => { nearest[i] = Math.min(nearest[i], dist(p, sample[far])); });
  }
  const closest = p => {
    let best = 0, bd = Infinity;
    for (let c = 0; c < centres.length; c++) {
      const d = dist(p, centres[c]);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  for (let round = 0; round < 12; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const p of sample) {
      const s = sums[closest(p)];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sums.forEach((s, c) => { if (s[3]) centres[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }

  const cover = new Uint8Array(N);
  const members = centres.map(() => []);
  for (let k = 0; k < N; k++) {
    cover[k] = closest(feature(k));
    if (k % 23 === 0) members[cover[k]].push(k);
  }
  // Tones of each area: average colours from its shades to its lights.
  const means = [], palettes = [];
  members.forEach((list, c) => {
    list.sort((p, q) => light[p] - light[q]);
    means[c] = list.length ? list.reduce((a, k) => a + light[k], 0) / list.length : centres[c][0];
    const tones = [];
    for (let i = 0; i < 7 && list.length >= 7; i++) {
      const from = Math.floor(list.length * (0.15 + 0.1 * i)), to = Math.max(from + 1, Math.floor(list.length * (0.25 + 0.1 * i)));
      const part = list.slice(from, to);
      tones.push(fine.map(plane => part.reduce((a, k) => a + plane[k], 0) / part.length));
    }
    if (!tones.length) {
      const k = list[0] ?? Math.max(0, cover.indexOf(c));
      tones.push(fine.map(plane => plane[k]));
    }
    palettes[c] = tones;
  });
  return { cover, palettes, means };
}

// ------------------------------------------------------------ contours

// Main outlines as ordered pixel chains, each pixel with the direction (in
// degrees) of the outline there. They play the part of the tracks.
function findContours(soft, canopy, W, H) {
  const N = W * H, mag = new Float32Array(N), dir = new Float32Array(N);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const k = y * W + x;
      for (const p of soft) {
        const gx = p[k - W + 1] + 2 * p[k + 1] + p[k + W + 1] - p[k - W - 1] - 2 * p[k - 1] - p[k + W - 1];
        const gy = p[k + W - 1] + 2 * p[k + W] + p[k + W + 1] - p[k - W - 1] - 2 * p[k - W] - p[k - W + 1];
        const m = Math.hypot(gx, gy);
        if (m > mag[k]) { mag[k] = m; dir[k] = Math.atan2(gy, gx); }
      }
    }
  }
  const sorted = Float32Array.from(mag).sort();
  const high = Math.max(28, sorted[Math.floor(N * 0.95)]), low = Math.max(16, high * 0.5);
  // Keep the crest of each edge.
  const crest = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const k = y * W + x;
      if (mag[k] < low || canopy[k]) continue;   // crowns will cover the woods
      const step = Math.round(Math.cos(dir[k])) + Math.round(Math.sin(dir[k])) * W;
      if (mag[k] >= mag[k + step] && mag[k] > mag[k - step]) crest[k] = 1;
    }
  }
  const chains = [], around = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
  const minLength = Math.max(14, Math.round(Math.min(W, H) * 0.035));
  for (let k = 0; k < N; k++) {
    if (crest[k] !== 1 || mag[k] < high) continue;
    const list = [k];
    crest[k] = 2;
    for (let i = 0; i < list.length; i++) {
      for (const d of around) if (crest[list[i] + d] === 1) { crest[list[i] + d] = 2; list.push(list[i] + d); }
    }
    if (list.length >= minLength) chains.push(list);
  }
  return chains.sort((a, b) => b.length - a.length).slice(0, MAX_CONTOURS)
    .map(list => list.map(k => ({ k, t: ((dir[k] * 180 / Math.PI + 90) % 360 + 360) % 360 })));
}

// ------------------------------------------------------------ canopy

// Textured vegetation, drawn with tree crowns: greenish, not too light, and
// rough. When much of the picture is green, its dark greyish or bluish masses
// are taken for woodland too; in other pictures (a portrait) they are not.
function findCanopy([r, g, b], light, W, H) {
  const N = W * H, mean = blur(light, W, H, 6);
  const square = blur(light.map(l => l * l), W, H, 6);
  const mask = new Float32Array(N);
  const isGreen = k => g[k] >= r[k] * 0.98 && g[k] > b[k] * 1.04;
  let greens = 0;
  for (let k = 0; k < N; k++) if (isGreen(k)) greens++;
  const countryside = greens > N * 0.3;
  for (let k = 0; k < N; k++) {
    const rough = Math.sqrt(Math.max(0, square[k] - mean[k] * mean[k]));
    const shady = countryside && mean[k] < 105 && r[k] < g[k] * 1.12 && b[k] < g[k] * 1.4;
    if ((shady && rough > 8) || (isGreen(k) && mean[k] < 135 && rough > 13)) mask[k] = 1;
  }
  const solid = blur(mask, W, H, 5), out = new Uint8Array(N);
  for (let k = 0; k < N; k++) out[k] = solid[k] > 0.55 ? 1 : 0;
  return out;
}

// ------------------------------------------------------------ details

// Small areas that stand out from their surroundings (roofs, cars, eyes,
// windows...). Lines cannot build them, so they grow as single elements.
function findDetails(cover, soft, canopy, W, H) {
  const N = W * H, seen = new Uint8Array(N), found = [];
  const min = Math.max(12, N * 0.00008), max = N * 0.02;
  for (let start = 0; start < N; start++) {
    if (seen[start]) continue;
    const id = cover[start], list = [start], rim = [];
    seen[start] = 1;
    for (let i = 0; i < list.length; i++) {
      const k = list[i], x = k % W;
      for (const n of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
        if (n < 0 || n >= N) continue;
        if (cover[n] !== id) rim.push(n);
        else if (!seen[n]) { seen[n] = 1; list.push(n); }
      }
    }
    if (list.length < min || list.length > max || !rim.length) continue;
    let woods = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const k of list) {
      const x = k % W, y = (k / W) | 0;
      woods += canopy[k];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (woods > list.length * 0.4) continue;
    // Thin, straggling patches are the gradient between two areas, not things.
    if (list.length / rim.length < 0.7) continue;
    const mean = (ks, p) => ks.reduce((a, k) => a + p[k], 0) / ks.length;
    const contrast = Math.hypot(...soft.map(p => mean(list, p) - mean(rim, p)));
    if (contrast < 22) continue;
    found.push({ list, x: (x0 + x1) / 2, y: (y0 + y1) / 2, weight: contrast * Math.sqrt(list.length) });
  }
  return found.sort((a, b) => b.weight - a.weight).slice(0, MAX_DETAILS);
}
