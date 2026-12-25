// "Cuevas del Pino" as a reusable function: an aerial view of a rural estate
// grown with the Substrate process (homage to Jared Tarbell).
//
//   const piece = createCuevasDelPino(canvas, { width: 620, seed: 7 });
//   piece.start();
//
// With a height too, the canvas takes that size: the estate is fitted in the
// middle and the countryside around it is generated to fill the rest.
//
//   createCuevasDelPino(canvas, { width: innerWidth, height: innerHeight }).start();
//
// Framework-agnostic and safe to import on the server: nothing touches the DOM
// until the function is called with a canvas.

// Reference photo size: every feature below is traced in its coordinates.
const IMG_W = 1138, IMG_H = 1524;

const GRAINS = 64;
const EMPTY = 10001;

const PATHS_START = 80;           // step at which tracks start to be drawn
const PATH_SPEED = 2;             // px of track per step
const BUILDINGS_START = 380;
const BUILDING_INTERVAL = 35;

// Growth durations, in simulation steps.
const TREE_GROWTH = 30;
const BUILDING_GROWTH = 70;
const POOL_GROWTH = 50;
const HEDGE_GROWTH = 90;
const PALM_GROWTH = 35;
const SMALL_GROWTH = 18;

// Flora.
const WOOD_TREES_PER_STEP = 2;
const GARDEN_TREE_CHANCE = 0.25;  // per step
const FLOWERS_START = 900;        // flowers bloom once the meadow is painted
const FLOWER_PATCHES_PER_STEP = 7;
const JARA_START = 300;
const JARA_COUNT = 160;

const DEG = Math.PI / 180;
const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// ------------------------------------------------------------ land cover

// Polygons in normalized photo coordinates (0..1).
const LAND = {
  sand: [
    [[0.30, 0.115], [0.40, 0.10], [0.43, 0.14], [0.35, 0.17]],
    [[0.30, 0.24], [0.34, 0.235], [0.36, 0.30], [0.31, 0.305]],
    [[0.46, 0.73], [0.60, 0.725], [0.62, 0.76], [0.60, 0.79], [0.47, 0.79]],
    [[0.60, 0.80], [0.72, 0.79], [0.80, 0.83], [0.85, 0.88], [0.76, 0.905], [0.64, 0.89], [0.60, 0.85]]
  ],
  lawn: [
    [[0.36, 0.16], [0.44, 0.15], [0.47, 0.20], [0.47, 0.30], [0.44, 0.32], [0.36, 0.31], [0.34, 0.24]],
    [[0.43, 0.48], [0.52, 0.47], [0.60, 0.50], [0.64, 0.58], [0.65, 0.68], [0.62, 0.72], [0.47, 0.72], [0.42, 0.62]],
    [[0.80, 0.78], [0.98, 0.77], [1.00, 0.88], [0.85, 0.88]]
  ],
  wood: [
    [[0.50, 0.08], [0.62, 0.05], [0.80, 0.01], [1.00, 0.00], [1.00, 0.60], [0.95, 0.60], [0.88, 0.57],
     [0.80, 0.57], [0.72, 0.53], [0.66, 0.50], [0.62, 0.44], [0.55, 0.40], [0.53, 0.34], [0.52, 0.24], [0.50, 0.15]],
    [[0.17, 0.26], [0.26, 0.25], [0.31, 0.31], [0.37, 0.345], [0.46, 0.335], [0.50, 0.40], [0.46, 0.46],
     [0.36, 0.465], [0.27, 0.45], [0.21, 0.38]],
    [[0.10, 0.10], [0.20, 0.08], [0.30, 0.09], [0.33, 0.11], [0.30, 0.17], [0.24, 0.20], [0.16, 0.19], [0.12, 0.15]],
    [[0.01, 0.04], [0.08, 0.035], [0.10, 0.065], [0.06, 0.08], [0.02, 0.07]],
    [[0.00, 0.46], [0.06, 0.445], [0.10, 0.46], [0.07, 0.49], [0.00, 0.49]]
  ],
  field: [
    [[0.00, 0.17], [0.10, 0.16], [0.16, 0.20], [0.17, 0.30], [0.15, 0.40], [0.00, 0.42]]
  ],
  dry: [
    [[0.00, 0.00], [1.00, 0.00], [1.00, 0.04], [0.75, 0.06], [0.50, 0.09], [0.35, 0.09], [0.10, 0.13], [0.00, 0.17]],
    [[0.00, 0.42], [0.15, 0.40], [0.18, 0.42], [0.14, 0.47], [0.00, 0.46]],
    [[0.28, 0.56], [0.31, 0.56], [0.37, 0.86], [0.34, 0.86]]
  ]
};
// Priority order: the first matching cover wins; meadow is the default.
const COVER_ORDER = ['sand', 'lawn', 'wood', 'field', 'dry'];
const COVER_ID = { meadow: 0, dry: 1, wood: 2, lawn: 3, sand: 4, field: 5 };
// Each sand painter takes one tone of the palette of the land it crosses, so
// neighbouring streaks show different greens, as in the original's palettes.
const COVER_PALETTES = [
  ['#6c963c', '#5f8a35', '#7ca848', '#8aae52', '#557f30', '#94b85e', '#6f9a48', '#4f7a2c', '#a2bf6a'], // meadow
  ['#aca86c', '#b5b57a', '#9c9a5e', '#c0b884', '#a3a26a', '#b8ae70'],                                  // dry grass
  ['#34402a', '#3e4c32', '#2c3824', '#46553a', '#3a4a2e'],                                             // woodland floor
  ['#7ea250', '#8cb35c', '#6e9446', '#9abd6a', '#86aa4e', '#a6c476'],                                  // lawn
  ['#d6c39c', '#cdb48a', '#dccba8', '#c8ae82'],                                                        // sand
  ['#58943a', '#4e8a32', '#64a044', '#70a84e', '#46802c', '#7cb058']                                   // mown field
].map(p => p.map(hex));
const INK_ALPHA = [0.28, 0.25, 0.1, 0.14, 0.06, 0.2];

function inPoly(u, v, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function coverAt(u, v) {
  for (const name of COVER_ORDER) {
    for (const poly of LAND[name]) if (inPoly(u, v, poly)) return COVER_ID[name];
  }
  return COVER_ID.meadow;
}

// Seeded smooth value noise (a few octaves), roughly 0..1 around 0.5.
function createNoise(random) {
  const perm = new Uint8Array(512), vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = random(); }
  for (let i = 255; i > 0; i--) {
    const j = (random() * (i + 1)) | 0;
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const at = (x, y) => vals[perm[(x & 255) + perm[y & 255]]];
  const smooth = t => t * t * (3 - 2 * t);
  const value = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x, y) => value(x, y) * 0.6 + value(x * 2.1 + 17, y * 2.1 + 31) * 0.28 + value(x * 4.3 + 5, y * 4.3 + 11) * 0.12;
}

// Farmhouses (cortijos) scattered over the generated countryside.
const CORTIJO_ROOFS = ['#b4483a', '#b8977a', '#a8896d', '#c9a77e', '#b4523e'];

// ------------------------------------------------------------ features

// Tracks: Catmull-Rom curves through normalized points; width in photo px.
const PATHS = [
  { w: 11, pts: [[0.42, 0.11], [0.47, 0.155], [0.49, 0.20], [0.48, 0.26], [0.48, 0.31], [0.50, 0.34], [0.51, 0.39],
                 [0.505, 0.42], [0.47, 0.46], [0.43, 0.52], [0.41, 0.58], [0.40, 0.65], [0.41, 0.72], [0.43, 0.80],
                 [0.45, 0.86], [0.47, 0.89], [0.52, 0.91], [0.60, 0.94], [0.70, 0.96], [0.80, 0.965], [0.90, 0.95], [1.0, 0.92]] },
  { w: 9, pts: [[0.46, 0.89], [0.35, 0.91], [0.22, 0.94], [0.10, 0.975], [0.0, 1.0]] },
  { w: 8, pts: [[0.505, 0.45], [0.56, 0.46], [0.585, 0.49], [0.59, 0.55], [0.60, 0.62], [0.61, 0.68], [0.63, 0.71]] },
  { w: 8, pts: [[0.505, 0.445], [0.55, 0.445], [0.60, 0.443], [0.62, 0.44]] },
  { w: 5, light: true, pts: [[0.34, 0.29], [0.35, 0.31], [0.39, 0.315], [0.45, 0.32]] },
  { w: 7, pts: [[0.36, 0.30], [0.37, 0.355], [0.39, 0.375], [0.45, 0.355], [0.49, 0.33]] },
  { w: 9, dry: true, pts: [[0.30, 0.56], [0.29, 0.60], [0.31, 0.65], [0.33, 0.72], [0.35, 0.80], [0.37, 0.87]] },
  { w: 6, pts: [[0.72, 0.83], [0.76, 0.86], [0.82, 0.875], [0.88, 0.875]] }
];

// Buildings in photo px: centre, size, rotation, roof style and colour.
const BUILDINGS = [
  { x: 390, y: 215, w: 90, d: 55, a: -35, roof: 'gable', c: '#c9a77e' },
  { x: 365, y: 300, w: 72, d: 45, a: -40, roof: 'gable', c: '#6f6c66' },
  { x: 350, y: 400, w: 70, d: 55, a: -30, roof: 'flat', c: '#eeeae0' },
  { x: 648, y: 548, w: 85, d: 60, a: 0, roof: 'gable', c: '#a89a86' },
  { x: 440, y: 1072, w: 30, d: 45, a: 0, roof: 'flat', c: '#e8e6e0' },
  { x: 950, y: 1075, w: 70, d: 95, a: -18, roof: 'gable', c: '#a8896d' },
  { x: 880, y: 1170, w: 360, d: 70, a: -18, roof: 'gable', c: '#b8977a' },
  { x: 735, y: 1186, w: 40, d: 24, a: -18, roof: 'gable', c: '#b4523e' },
  { x: 995, y: 960, w: 130, d: 62, a: -20, roof: 'gable', c: '#b4483a' }
];
const POOL = { x: 833, y: 965, w: 92, d: 52, a: -10 };
const PANELS = [
  { x: 755, y: 1228, w: 90, d: 40, a: -18 },
  { x: 560, y: 1395, w: 130, d: 22, a: -2 }
];
const CARS = [
  { x: 697, y: 685, w: 20, d: 11, a: -20, c: '#9a2b22' },
  { x: 538, y: 1170, w: 20, d: 11, a: 0, c: '#e8e8e4' },
  { x: 545, y: 1196, w: 20, d: 11, a: 0, c: '#8a8c90' }
];
const PALMS = [[430, 1235], [452, 1265], [440, 1300], [595, 1310], [540, 1075], [610, 1290]];
const HEDGES = [
  [[742, 940], [745, 1060]],
  [[1078, 1030], [1095, 1150], [1100, 1260]],
  [[700, 1300], [760, 1340], [860, 1345]]
];
const POND = { x: 452, y: 378, rx: 32, ry: 24 };
const TANKS = [[268, 162], [288, 158]];

const WOOD_GREENS = ['#2f3b2a', '#3a4834', '#45543c', '#334030', '#56606a', '#626c6a', '#4c5a44'].map(hex);
const GARDEN_GREENS = ['#3f5a2c', '#4a6a34', '#36502a', '#55703c'].map(hex);
const SHADOW = [30, 34, 22];
const TRACK = [222, 205, 168];
const TRACK_DRY = [196, 178, 132];
const WHITEWASH = [246, 244, 236];

// Native trees of the Sierra Morena (Córdoba) monte. Radii in photo px.
// w: relative abundance; lumps/spread shape the crown.
const SPECIES = {
  encina:     { w: 40, r: [11, 24], lumps: [4, 6], spread: 0.4,      // holm oak: dense, dark grey-green
                greens: ['#2f3b2a', '#3a4834', '#334030', '#45543c', '#56606a'] },
  alcornoque: { w: 22, r: [12, 26], lumps: [6, 9], spread: 0.55,     // cork oak: wider, more open crown
                greens: ['#4a5a36', '#55663e', '#5f6e48', '#626c6a'] },
  quejigo:    { w: 10, r: [10, 20], lumps: [5, 7], spread: 0.45,     // Portuguese oak: lighter green
                greens: ['#5f7445', '#6b8050', '#58703f'] },
  pino:       { w: 10, r: [14, 28], umbrella: true,                  // stone pine: flat umbrella crown
                greens: ['#2c4434', '#34503c', '#3d5a44'] },
  madrono:    { w: 9, r: [7, 13], lumps: [3, 5], spread: 0.35,       // strawberry tree, red-orange fruit
                greens: ['#3c5a2e', '#466834'], fruit: [208, 85, 42] },
  acebuche:   { w: 9, r: [6, 12], lumps: [3, 5], spread: 0.35,       // wild olive: small and silvery
                greens: ['#7d8a6a', '#8a9576', '#77846a'] }
};
Object.values(SPECIES).forEach(sp => { sp.greens = sp.greens.map(hex); });
const SPECIES_LIST = Object.values(SPECIES);

// Jaral: gum rockrose (Cistus ladanifer) shrubs, dark and sticky, dotted with
// white flowers with a maroon blotch. They colonise the edges of the monte.
const JARA_GREENS = ['#34422a', '#3c4a30', '#2f3b26'].map(hex);

// Spring flowers of the Sierra Morena. The photo shows no flowers, so their
// fields are generated anew on every run: each species only settles on the
// kind of ground where it grows (poppies and chamomile in open meadow, broom
// and French lavender on dry poor soil, a planted bed on the lawns...), as an
// irregular drift of random size, shape and place.
const FLOWER_SPECIES = [
  { name: 'amapolas y manzanilla', covers: ['meadow', 'field'],
    colors: [['#c62f25', 5], ['#d9412f', 3], ['#f3efe4', 3], ['#e8c53a', 1]] },
  { name: 'manzanilla', covers: ['meadow', 'field'], colors: [['#f4f1e6', 5], ['#e9cf4a', 2]] },
  { name: 'viborera', covers: ['meadow', 'dry'], colors: [['#6a4c9c', 4], ['#7e63b5', 3], ['#e6c43a', 1]] },
  { name: 'margarita amarilla', covers: ['meadow', 'lawn'], colors: [['#eccb36', 5], ['#f3efe4', 2], ['#d8a826', 1]] },
  { name: 'retama y jaramago', covers: ['dry'], colors: [['#e2bf2c', 5], ['#efd34e', 3], ['#c9a22a', 1]] },
  { name: 'cantueso', covers: ['dry', 'meadow'], colors: [['#85509c', 4], ['#9a6ab0', 3], ['#6e4486', 2]] },
  { name: 'jardín', covers: ['lawn'], colors: [['#d94b6a', 2], ['#f2efe6', 2], ['#e6c040', 2], ['#8a5fb0', 2]] }
].map(sp => ({ ...sp, covers: sp.covers.map(c => COVER_ID[c]), colors: sp.colors.map(([c, w]) => [hex(c), w]) }));

// ------------------------------------------------------------ options

export const ASPECT_RATIO = IMG_W / IMG_H;

export const DEFAULTS = {
  seed: null,             // integer: same seed + same options = same picture; null = random
  width: 620,             // drawing resolution in px (height follows ASPECT_RATIO)
  // Canvas height in px. Given, the canvas is width × height, the estate is
  // fitted inside and the land around it is generated, coherent with it.
  height: null,
  inset: null,            // with a height: { top, right, bottom, left } px the estate keeps clear of
  stepsPerSecond: 15,     // simulation speed
  maxSteps: 2400,         // the animation stops here
  maxCracks: 260,         // simultaneous lines
  grainAlpha: 0.2,        // opacity of the sand
  inkStrength: 1,         // multiplier of the line opacity
  treeDensity: 1,         // multiplier of trees and shrubs
  flowerFields: null,     // number of flower fields; null = 6 to 9 at random
  flowerDensity: 1,       // multiplier of flowers within each field
  background: '#ffffff',
  ink: '#202416',
  // Replacements for the colours of each land: { meadow, dry, wood, lawn, sand,
  // field, trees }, each an array of hex colours. Missing ones keep the original.
  palettes: {},
  layers: {
    paths: true, buildings: true, garden: true, trees: true, flowers: true,
    contours: true, details: true          // only with a scene
  },
  // Another picture to compose instead of the estate: a scene made by
  // createScene() in analizar-imagen.js. Without a height it sets the size, so
  // width is ignored; with one, the picture is fitted inside and the land around
  // it is made from the picture. Lands, flowers and palettes do not apply.
  scene: null,
  fidelity: 0.6,          // with a scene: 0 = only its palette, 1 = its exact colours
  onProgress: null,       // (0..1) => void
  onFinish: null          // () => void
};

// Small seeded generator (mulberry32).
function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ piece

export function createCuevasDelPino(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  let o, layers, scene, palettes, inkAlpha, treeColors, ink, random, seed;

  const rand = (a, b) => a + random() * (b - a);
  const pick = arr => arr[(random() * arr.length) | 0];
  // Fisher-Yates. sort() with a random comparator would not repeat for a seed.
  const shuffle = arr => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = (random() * (i + 1)) | 0;
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  function configure(changes) {
    options = { ...options, ...changes };
    o = { ...DEFAULTS, ...options };
    layers = { ...DEFAULTS.layers, ...options.layers };
    const custom = o.palettes || {};
    palettes = COVER_PALETTES.slice();
    for (const name of Object.keys(COVER_ID)) {
      if (custom[name]?.length) palettes[COVER_ID[name]] = custom[name].map(hex);
    }
    treeColors = custom.trees?.length ? custom.trees.map(hex) : null;
    ink = hex(o.ink);
    scene = o.scene;
    inkAlpha = scene ? scene.inkAlpha : INK_ALPHA;
    if (scene) palettes = scene.palettes;
  }

  // ------------------------------------------------------------ state

  let W, H, S, img, buf, grid, protect, reserved, cover, tone;
  // Where the estate sits on the canvas (offset and size, canvas px), how much
  // larger the canvas is than the estate, and the farmhouses generated around it.
  let OX, OY, EW, EH, A, framed, crackLimit, cortijos;
  const X = px => OX + px * S, Y = py => OY + py * S;   // photo px to canvas px
  let cracks, paths, sprites, schedule, stepCount, stepBudget, gardenTrees, woodTrees;
  let treeBudget, canopyShare, pineA, pineB, jaraLeft, flowerFields;

  // While a sprite is being composed, every drawing call goes into it instead
  // of the canvas, so the finished element can then be revealed gradually.
  let drawTarget = null;

  // A feature composed off-canvas and revealed pixel by pixel in order of a
  // growth key (distance from a tree's centre, expansion of a building from its
  // middle, length along a hedge...), so it grows instead of popping in.
  class Sprite {
    constructor(keyFn, duration) {
      this.keyFn = keyFn;
      this.duration = duration;
      this.px = new Map();
    }
    plot(x, y, c, a) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
      const k = y * W + x;
      let p = this.px.get(k);
      if (!p) { p = [0, 0, 0, 0]; this.px.set(k, p); }
      // "Over" compositing inside the sprite.
      const outA = a + p[3] * (1 - a);
      for (let i = 0; i < 3; i++) p[i] = (c[i] * a + p[i] * p[3] * (1 - a)) / outA;
      p[3] = outA;
    }
    finish() {
      this.list = [];
      for (const [k, p] of this.px) {
        this.list.push({ k, p, key: this.keyFn(k % W, (k / W) | 0) });
      }
      this.px = null;
      this.list.sort((a, b) => a.key - b.key);
      this.min = this.list.length ? this.list[0].key : 0;
      this.max = this.list.length ? this.list[this.list.length - 1].key : 0;
      this.progress = this.min;
      this.i = 0;
    }
    step() {
      const span = Math.max(1e-6, this.max - this.min);
      const t = (this.progress - this.min) / span;
      this.progress += (span / this.duration) * (1.5 - t); // ease-out growth
      while (this.i < this.list.length && this.list[this.i].key <= this.progress) {
        const { k, p } = this.list[this.i++];
        plot(k % W, (k / W) | 0, p, p[3]);
        protect[k] = 1;
      }
      return this.i < this.list.length;
    }
  }

  function grow(keyFn, duration, draw) {
    const s = new Sprite(keyFn, duration);
    drawTarget = s;
    draw();
    drawTarget = null;
    s.finish();
    sprites.push(s);
  }

  const radial = (x, y) => (px, py) => Math.hypot(px - x, py - y);

  // Rectangular expansion from the centre of a rotated footprint.
  const boxGrowth = (x, y, angle, hu, hv) => {
    const ux = Math.cos(angle * DEG), uy = Math.sin(angle * DEG);
    return (px, py) => {
      const dx = px - x, dy = py - y;
      return Math.max(Math.abs(dx * ux + dy * uy) / hu, Math.abs(-dx * uy + dy * ux) / hv);
    };
  };

  // Sweep along a direction, from (x0, y0) towards (x1, y1).
  const sweep = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    return (px, py) => (px - x0) * ux + (py - y0) * uy;
  };

  function plot(x, y, c, a) {
    if (drawTarget) { drawTarget.plot(x, y, c, a); return; }
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 4;
    const inv = 1 - a;
    buf[i]     = buf[i]     * inv + c[0] * a;
    buf[i + 1] = buf[i + 1] * inv + c[1] * a;
    buf[i + 2] = buf[i + 2] * inv + c[2] * a;
  }

  function markProtected(x, y) {
    if (drawTarget) return; // sprites protect their pixels as they reveal them
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < W && y < H) protect[y * W + x] = 1;
  }

  function disc(cx, cy, radius, c, a, mark = true) {
    const r2 = radius * radius;
    const R = Math.ceil(radius);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const edge = Math.min(1, (r2 - d2) / (radius * 1.2) + 0.25);
        plot(cx + dx, cy + dy, c, a * edge);
        if (mark) markProtected(cx + dx, cy + dy);
      }
    }
  }

  // Rotated rectangle in canvas px; colorAt(lu, lv) returns [color, alpha] or null.
  function rect(cx, cy, angle, hu, hv, colorAt, mark = true) {
    const ux = Math.cos(angle * DEG), uy = Math.sin(angle * DEG);
    const vx = -uy, vy = ux;
    const R = Math.ceil(Math.hypot(hu, hv));
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const lu = dx * ux + dy * uy, lv = dx * vx + dy * vy;
        if (Math.abs(lu) > hu || Math.abs(lv) > hv) continue;
        const p = colorAt(lu, lv);
        if (p) plot(cx + dx, cy + dy, p[0], p[1]);
        if (mark) markProtected(cx + dx, cy + dy);
      }
    }
  }

  function forRect(cx, cy, angle, hu, hv, fn) {
    const ux = Math.cos(angle * DEG), uy = Math.sin(angle * DEG);
    const R = Math.ceil(Math.hypot(hu, hv));
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const lu = dx * ux + dy * uy, lv = -dx * uy + dy * ux;
        if (Math.abs(lu) <= hu && Math.abs(lv) <= hv) fn((cx + dx) | 0, (cy + dy) | 0);
      }
    }
  }

  // ------------------------------------------------------------ substrate

  class SandPainter {
    constructor() { this.g = rand(0.01, 0.1); this.v = random(); this.c = [0, 0, 0]; }
    render(x, y, ox, oy) {
      this.g = Math.min(1, Math.max(0, this.g + rand(-0.05, 0.05)));
      const w = this.g / (GRAINS - 1);
      for (let i = 0; i < GRAINS; i++) {
        const a = o.grainAlpha - i * o.grainAlpha / GRAINS;
        const s = Math.sin(Math.sin(i * w));
        const px = (ox + (x - ox) * s) | 0, py = (oy + (y - oy) * s) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const k = py * W + px;
        if (protect[k]) continue;
        // Each grain takes this painter's tone of the land it falls on.
        const pal = palettes[cover[k]];
        const base = pal[(this.v * pal.length) | 0], f = tone[k], c = this.c;
        c[0] = base[0] * f; c[1] = base[1] * f; c[2] = base[2] * f;
        if (scene) {
          // Mixed with the picture's own colour there, lighter or darker by painter.
          const q = o.fidelity, own = q * (0.92 + 0.16 * this.v);
          for (let j = 0; j < 3; j++) c[j] = c[j] * (1 - q) + scene.pixels[j][k] * own;
        }
        plot(px, py, c, a);
      }
    }
  }

  class Crack {
    constructor(seed) {
      this.sp = new SandPainter();
      if (seed) this.start(seed.x, seed.y, seed.t); else this.findStart();
    }
    start(x, y, t) {
      this.x = x + 0.61 * Math.cos(t * DEG);
      this.y = y + 0.61 * Math.sin(t * DEG);
      this.t = t;
    }
    findStart() {
      for (let tries = 0; tries < 2000; tries++) {
        const px = (random() * W) | 0, py = (random() * H) | 0;
        const v = grid[py * W + px];
        if (v < 10000) {
          this.start(px, py, v + (random() < 0.5 ? -90 : 90) + rand(-2.1, 2.1));
          return;
        }
      }
      this.start(W / 2, H / 2, rand(0, 360));
    }
    move() {
      this.x += 0.42 * Math.cos(this.t * DEG);
      this.y += 0.42 * Math.sin(this.t * DEG);
      const z = 0.33;
      const cx = (this.x + rand(-z, z)) | 0;
      const cy = (this.y + rand(-z, z)) | 0;
      this.regionColor();
      if (cx >= 0 && cx < W && cy >= 0 && cy < H) {
        const k = cy * W + cx;
        if (!protect[k]) plot(cx, cy, ink, Math.min(1, inkAlpha[cover[k]] * o.inkStrength));
        const v = grid[k];
        if (v > 10000 || Math.abs(v - this.t) < 5) {
          grid[k] = this.t | 0;
        } else if (Math.abs(v - this.t) > 2) {
          this.findStart(); spawn();
        }
      } else {
        this.findStart(); spawn();
      }
    }
    regionColor() {
      let rx = this.x, ry = this.y;
      const rad = (this.t + 90) * DEG;
      const dx = 0.81 * Math.cos(rad), dy = 0.81 * Math.sin(rad);
      for (;;) {
        rx += dx; ry += dy;
        const cx = rx | 0, cy = ry | 0;
        if (cx < 0 || cx >= W || cy < 0 || cy >= H) break;
        if (grid[cy * W + cx] <= 10000) break;
      }
      this.sp.render(rx, ry, this.x, this.y);
    }
  }

  function spawn(seed) {
    if (cracks.length < crackLimit) cracks.push(new Crack(seed));
  }

  // ------------------------------------------------------------ painters

  function tree(x, y, r, palette, alpha = 0.9) {
    const col = pick(treeColors || palette);
    disc(x + r * 0.35, y + r * 0.45, r, SHADOW, 0.3);
    // Lumpy crown built from a few overlapping discs.
    const lumps = 3 + ((random() * 3) | 0);
    for (let i = 0; i < lumps; i++) {
      const a = rand(0, 2 * Math.PI), d = r * rand(0, 0.4);
      disc(x + d * Math.cos(a), y + d * Math.sin(a), r * rand(0.55, 0.8), shade(col, rand(0.9, 1.1)), alpha);
    }
    disc(x - r * 0.3, y - r * 0.3, r * 0.4, shade(col, 1.35), 0.3);
  }

  // Stone pines grow in groves, so their weight follows a slow noise field.
  function pickSpecies(x, y) {
    const n = (Math.sin(x * 0.025 + pineA) * Math.sin(y * 0.021 + pineB) + 1) / 2;
    const weights = SPECIES_LIST.map(sp => sp === SPECIES.pino ? sp.w * (n > 0.72 ? 8 : 0.15) : sp.w);
    let t = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) if ((t -= weights[i]) <= 0) return SPECIES_LIST[i];
    return SPECIES.encina;
  }

  function speciesTree(sp, x, y, r) {
    const col = pick(treeColors || sp.greens);
    disc(x + r * 0.35, y + r * 0.45, r, SHADOW, sp.umbrella ? 0.38 : 0.3);
    if (sp.umbrella) {
      // Smooth flat canopy with short radial needle strokes.
      disc(x, y, r, col, 0.92);
      for (let i = 0; i < r * 4; i++) {
        const a = rand(0, 2 * Math.PI), d0 = rand(0.15, 0.9) * r, c = shade(col, rand(0.75, 1.35));
        for (let t = 0; t < 2.5; t += 0.5) plot(x + (d0 + t) * Math.cos(a), y + (d0 + t) * Math.sin(a), c, 0.45);
      }
      disc(x - r * 0.25, y - r * 0.25, r * 0.5, shade(col, 1.25), 0.22);
    } else {
      const lumps = sp.lumps[0] + ((random() * (sp.lumps[1] - sp.lumps[0] + 1)) | 0);
      for (let i = 0; i < lumps; i++) {
        const a = rand(0, 2 * Math.PI), d = r * rand(0, sp.spread);
        disc(x + d * Math.cos(a), y + d * Math.sin(a), r * rand(0.5, 0.78), shade(col, rand(0.88, 1.12)), 0.9);
      }
      disc(x - r * 0.3, y - r * 0.3, r * 0.4, shade(col, 1.35), 0.3);
    }
    if (sp.fruit) {
      for (let i = 0; i < 6; i++) {
        const a = rand(0, 2 * Math.PI), d = rand(0, 0.8) * r;
        disc(x + d * Math.cos(a), y + d * Math.sin(a), 0.9, sp.fruit, 0.9);
      }
    }
  }

  function nearWood(x, y) {
    for (const d of [9, 15]) {
      for (let a = 0; a < 8; a++) {
        const px = (x + d * S * 2 * Math.cos(a * Math.PI / 4)) | 0;
        const py = (y + d * S * 2 * Math.sin(a * Math.PI / 4)) | 0;
        if (px >= 0 && py >= 0 && px < W && py < H && cover[py * W + px] === COVER_ID.wood) return true;
      }
    }
    return false;
  }

  function plantJara() {
    if (jaraLeft <= 0) return;
    for (let tries = 0; tries < 40; tries++) {
      const x = random() * W, y = random() * H;
      const k = (y | 0) * W + (x | 0);
      const c = cover[k];
      if (c !== COVER_ID.meadow && c !== COVER_ID.dry && c !== COVER_ID.field) continue;
      if (protect[k] || reserved[k] || !nearWood(x, y)) continue;
      const r = rand(5, 10) * S;
      jaraLeft--;
      grow(radial(x, y), 15, () => {
        disc(x + r * 0.35, y + r * 0.4, r, SHADOW, 0.28);
        disc(x, y, r, pick(treeColors || JARA_GREENS), 0.9);
        const flowers = 2 + ((random() * 4) | 0);
        for (let i = 0; i < flowers; i++) {
          const a = rand(0, 2 * Math.PI), d = rand(0, 0.75) * r;
          const fx = x + d * Math.cos(a), fy = y + d * Math.sin(a);
          disc(fx, fy, 1.1, [244, 241, 234], 0.95);
          if (random() < 0.5) plot(fx + 0.5, fy, [110, 32, 48], 0.8);
        }
      });
      return;
    }
  }

  // Irregular drift outline: radius modulated by a few random lobes.
  function fieldRadius(f, angle) {
    return f.R * (1 + f.a2 * Math.sin(2 * angle + f.p2) + f.a3 * Math.sin(3 * angle + f.p3)
                    + f.a5 * Math.sin(5 * angle + f.p5));
  }

  function makeFlowerFields() {
    const fields = [];
    const wanted = Math.round((o.flowerFields ?? 6 + ((random() * 4) | 0)) * A);
    for (let tries = 0; tries < 600 && fields.length < wanted; tries++) {
      const x = random() * W, y = random() * H;
      const k = (y | 0) * W + (x | 0);
      if (reserved[k]) continue;
      const options = FLOWER_SPECIES.filter(sp => sp.covers.includes(cover[k]));
      if (!options.length) continue;
      const sp = pick(options);
      const R = (cover[k] === COVER_ID.lawn ? rand(0.03, 0.05) : rand(0.045, 0.1)) * EW;
      // Keep drifts apart so each reads as its own field.
      if (fields.some(f => Math.hypot(f.x - x, f.y - y) < (f.R + R) * 1.1)) continue;
      const patch = 11 * S;
      fields.push({
        x, y, R, sp,
        a2: rand(0.05, 0.25), a3: rand(0.05, 0.18), a5: rand(0, 0.1),
        p2: rand(0, 6.3), p3: rand(0, 6.3), p5: rand(0, 6.3),
        quota: Math.round((R * R) / (patch * patch) * rand(1.2, 1.8) * o.flowerDensity)
      });
    }
    return fields;
  }

  function weightedColor(colors) {
    let t = random() * colors.reduce((a, c) => a + c[1], 0);
    for (const [c, w] of colors) if ((t -= w) <= 0) return c;
    return colors[0][0];
  }

  function plantFlowers() {
    const open = flowerFields.filter(f => f.quota > 0);
    if (!open.length) return;
    for (let n = 0; n < FLOWER_PATCHES_PER_STEP * A; n++) {
      const field = pick(open);
      if (field.quota <= 0) continue;
      for (let tries = 0; tries < 25; tries++) {
        const angle = rand(0, 2 * Math.PI);
        const rim = fieldRadius(field, angle);
        const d = rim * Math.sqrt(random());
        const x = field.x + d * Math.cos(angle), y = field.y + d * Math.sin(angle);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const k = (y | 0) * W + (x | 0);
        // Only on this species' own ground, never on tracks, buildings or trees.
        if (!field.sp.covers.includes(cover[k]) || protect[k] || reserved[k]) continue;
        // Flowers grow in drifts that thin out towards the field's edge.
        const drift = (Math.sin(x * 0.05 + pineB) * Math.sin(y * 0.045 + pineA) + 1) / 2;
        const edge = Math.min(1, (1 - d / rim) * 2.5) ** 2;
        if (random() > (0.3 + 0.7 * drift) * edge) continue;
        const r = rand(8, 16) * S; // photo px, so drifts keep their size at any canvas size
        const dots = Math.round(r * r * 0.4), petal = 0.8 + 0.9 * S;
        field.quota--;
        grow(radial(x, y), 12, () => {
          for (let i = 0; i < dots; i++) {
            const a = rand(0, 2 * Math.PI), dist = r * Math.sqrt(random());
            const fx = x + dist * Math.cos(a), fy = y + dist * Math.sin(a);
            const px = fx | 0, py = fy | 0;
            if (px < 0 || py < 0 || px >= W || py >= H || protect[py * W + px]) continue;
            disc(fx, fy, petal, weightedColor(field.sp.colors), rand(0.8, 0.95));
          }
        });
        break;
      }
    }
  }

  function freeSpot(x, y, r) {
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const px = (x + dx * 0.7) | 0, py = (y + dy * 0.7) | 0;
      if (px < 0 || py < 0 || px >= W || py >= H || reserved[py * W + px]) return false;
    }
    return true;
  }

  function plantWoodTrees() {
    if (woodTrees <= 0) return;
    woodTrees--;
    treeBudget += WOOD_TREES_PER_STEP * o.treeDensity * A;
    for (; treeBudget >= 1; treeBudget--) {
      for (let tries = 0; tries < 30; tries++) {
        const x = random() * W, y = random() * H;
        const k = (y | 0) * W + (x | 0);
        if (cover[k] !== COVER_ID.wood) continue;
        const sp = pickSpecies(x, y);
        const r = rand(sp.r[0], sp.r[1]) * S;
        if (!freeSpot(x, y, r)) continue;
        grow(radial(x, y), TREE_GROWTH, () => speciesTree(sp, x, y, r));
        break;
      }
    }
  }

  function plantGardenTree() {
    if (gardenTrees <= 0 || random() > GARDEN_TREE_CHANCE * o.treeDensity) return;
    for (let tries = 0; tries < 30; tries++) {
      const x = random() * W, y = random() * H;
      const c = cover[(y | 0) * W + (x | 0)];
      // Gardens are planted much more densely than open meadow.
      const ok = c === COVER_ID.lawn ? true : (c === COVER_ID.meadow && random() < 0.08);
      if (!ok) continue;
      const r = rand(7, 16) * S;
      if (!freeSpot(x, y, r)) continue;
      grow(radial(x, y), TREE_GROWTH, () => tree(x, y, r, GARDEN_GREENS));
      gardenTrees--;
      break;
    }
  }

  class Track {
    constructor(def) {
      this.w = def.w * S;
      this.color = def.light ? [236, 230, 214] : def.dry ? TRACK_DRY : TRACK;
      let pts = def.pts.map(([u, v]) => [OX + u * EW, OY + v * EH]);
      if (framed) pts = extendTrack(def.pts, pts);
      this.points = sampleCurve(pts);
      this.i = 0;
    }
    step() {
      for (let n = 0; n < PATH_SPEED && this.i < this.points.length; n++) {
        const [x, y, a] = this.points[this.i++];
        disc(x, y, this.w + 1.5 * S, [150, 132, 96], 0.12);
        disc(x, y, this.w, shade(this.color, rand(0.95, 1.04)), 0.55);
        // Tracks act as boundaries: new cracks stop at them and branch off.
        const R = Math.ceil(this.w);
        for (let dy = -R; dy <= R; dy++) {
          for (let dx = -R; dx <= R; dx++) {
            const px = (x + dx) | 0, py = (y + dy) | 0;
            if (px < 0 || py < 0 || px >= W || py >= H || dx * dx + dy * dy > this.w * this.w) continue;
            const k = py * W + px;
            if (grid[k] > 10000) grid[k] = ((a % 360) + 360) % 360 | 0;
          }
        }
      }
      return this.i < this.points.length;
    }
  }

  // A track that leaves the estate goes on, meandering, to the edge of the canvas.
  function extendTrack(norm, pts) {
    const onEdge = ([u, v]) => u <= 0.001 || u >= 0.999 || v <= 0.001 || v >= 0.999;
    const out = pts.slice();
    const grow = (end, prev, push) => {
      let [x, y] = end, a = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
      const step = 45 * S, margin = 30 * S;
      for (let n = 0; n < 200 && x > -margin && y > -margin && x < W + margin && y < H + margin; n++) {
        a += rand(-0.22, 0.22);
        x += step * Math.cos(a); y += step * Math.sin(a);
        push([x, y]);
      }
    };
    if (onEdge(norm[norm.length - 1])) grow(pts[pts.length - 1], pts[pts.length - 2], p => out.push(p));
    if (onEdge(norm[0])) grow(pts[0], pts[1], p => out.unshift(p));
    return out;
  }

  function sampleCurve(pts) {
    const out = [];
    const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) {
      const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(2, Math.ceil(len));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        const x = f(p0[0], p1[0], p2[0], p3[0]), y = f(p0[1], p1[1], p2[1], p3[1]);
        const angle = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) / DEG;
        out.push([x, y, angle]);
      }
    }
    return out;
  }

  function drawBuilding(b) {
    const x = X(b.x), y = Y(b.y), hu = b.w * S / 2, hv = b.d * S / 2;
    const roof = hex(b.c);
    // Whitewash: lime-washed walls and threshold around the building.
    rect(x, y, b.a, hu + 3 * S, hv + 3 * S, (lu, lv) => {
      const edge = Math.min(hu + 3 * S - Math.abs(lu), hv + 3 * S - Math.abs(lv));
      return [WHITEWASH, Math.min(0.9, 0.4 + edge * 0.3)];
    });
    rect(x + 6 * S, y + 6 * S, b.a, hu, hv, () => [SHADOW, 0.35]);
    if (b.roof === 'flat') {
      rect(x, y, b.a, hu, hv, (lu, lv) =>
        Math.abs(lu) > hu - 1.2 || Math.abs(lv) > hv - 1.2 ? [[160, 155, 142], 1] : [shade(roof, rand(0.97, 1.02)), 1]);
    } else {
      // Gabled roof: ridge along the long side, tile rows, darker eaves.
      const along = hu >= hv;
      rect(x, y, b.a, hu, hv, (lu, lv) => {
        const across = along ? lv : lu;
        const half = along ? hv : hu;
        if (Math.abs(across) < 0.8) return [shade(roof, 0.62), 1];
        if (Math.abs(lu) > hu - 1 || Math.abs(lv) > hv - 1) return [shade(roof, 0.55), 1];
        const tiles = Math.abs(across) % 2.2 < 0.6 ? 0.88 : 1;
        const pitch = across < 0 ? 1.05 : 0.82;
        return [shade(roof, tiles * pitch * rand(0.97, 1.03)), 1];
      });
    }
  }

  function drawPool(p) {
    const x = X(p.x), y = Y(p.y), hu = p.w * S / 2, hv = p.d * S / 2;
    rect(x, y, p.a, hu + 5 * S, hv + 5 * S, () => [WHITEWASH, 0.95]);
    rect(x, y, p.a, hu, hv, (lu, lv) => {
      const depth = 0.5 + 0.5 * (lu + hu) / (2 * hu);
      return [[95 - 25 * depth, 205 - 20 * depth, 200 - 5 * depth], 1];
    });
  }

  function drawPanels(p) {
    rect(X(p.x), Y(p.y), p.a, p.w * S / 2, p.d * S / 2, (lu, lv) =>
      Math.abs(lu) % (8 * S) < 0.7 || Math.abs(lv) % (8 * S) < 0.7 ? [[150, 160, 175], 1] : [[44, 58, 92], 1]);
  }

  function drawCar(c) {
    const col = hex(c.c);
    rect(X(c.x) + 2 * S, Y(c.y) + 2 * S, c.a, c.w * S / 2, c.d * S / 2, () => [SHADOW, 0.4]);
    rect(X(c.x), Y(c.y), c.a, c.w * S / 2, c.d * S / 2, (lu) =>
      Math.abs(lu) < c.w * S * 0.15 ? [shade(col, 0.6), 1] : [col, 1]);
  }

  function drawPalm([px, py]) {
    const x = X(px), y = Y(py), len = rand(18, 24) * S;
    const fronds = 8;
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * 2 * Math.PI + rand(-0.2, 0.2);
      for (let t = 0; t <= len; t += 0.6) {
        const w = (1 - t / len) * 2.2 * S + 0.6;
        const fx = x + t * Math.cos(a), fy = y + t * Math.sin(a);
        disc(fx + 5 * S, fy + 6 * S, w, SHADOW, 0.08);
        disc(fx, fy, w, [64 + t, 96 + t * 0.6, 48], 0.5);
      }
    }
    disc(x, y, 2.5 * S, [70, 62, 40], 0.9);
  }

  function drawHedge(pts) {
    const curve = sampleCurve(pts.map(([x, y]) => [X(x), Y(y)]));
    for (let i = 0; i < curve.length; i += Math.max(1, (3 * S) | 0)) {
      const [x, y] = curve[i];
      disc(x + 3 * S, y + 3 * S, 7 * S, SHADOW, 0.2);
      disc(x, y, rand(6, 8) * S, pick(treeColors || WOOD_GREENS), 0.6);
    }
  }

  function drawPond(p) {
    const x = X(p.x), y = Y(p.y), rx = p.rx * S, ry = p.ry * S;
    const R = Math.ceil(Math.max(rx, ry));
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (d > 1) continue;
        plot(x + dx, y + dy, [60 + d * 30, 110 + d * 25, 50], 0.85);
        markProtected(x + dx, y + dy);
      }
    }
  }

  // ------------------------------------------------------------ setup

  // -------------------------------------------------------- scene from a picture

  // An outline of the picture drawn progressively. Like the tracks, it is a
  // boundary: cracks stop at it and branch off.
  class Contour {
    constructor(chain) { this.chain = chain; this.i = 0; }
    step() {
      for (let n = 0; n < 4 && this.i < this.chain.length; n++) {
        const { k, t } = this.chain[this.i++];
        if (!protect[k]) plot(k % W, (k / W) | 0, ink, Math.min(1, 0.3 * o.inkStrength));
        if (grid[k] > 10000) grid[k] = t | 0;
      }
      return this.i < this.chain.length;
    }
  }

  function growDetail(d) {
    const size = Math.sqrt(d.list.length);
    grow(radial(d.x, d.y), Math.min(BUILDING_GROWTH, SMALL_GROWTH + size), () => {
      for (const k of d.list) {
        const f = rand(0.95, 1.05);
        plot(k % W, (k / W) | 0, scene.pixels.map(p => p[k] * f), 0.92);
      }
    });
  }

  function plantCanopy() {
    if (woodTrees <= 0) return;
    woodTrees--;
    treeBudget += WOOD_TREES_PER_STEP * o.treeDensity * canopyShare * A;
    for (; treeBudget >= 1; treeBudget--) {
      for (let tries = 0; tries < 60; tries++) {
        const x = random() * W, y = random() * H, k = (y | 0) * W + (x | 0);
        if (!scene.canopy[k]) continue;
        const r = rand(9, 20) * S;
        grow(radial(x, y), TREE_GROWTH, () => tree(x, y, r, [scene.pixels.map(p => p[k])]));
        break;
      }
    }
  }

  // The picture fitted at (OX, OY) with scale f on the whole canvas. Around it
  // the land is made from the picture itself: mirrored copies of its colour
  // areas, light and canopy, warped more and more with the distance, so the
  // edges carry on seamlessly and further out it reads as new land.
  function frameScene(src, f) {
    const sw = src.width, sh = src.height, size = Math.min(sw, sh), N = W * H;
    const warpX = createNoise(random), warpY = createNoise(random);
    const fold = (t, n) => {
      const m = ((t % (2 * n)) + 2 * n) % (2 * n);
      return m < n ? m : 2 * n - 1 - m;
    };
    const owner = new Int32Array(sw * sh).fill(-1);
    src.details.forEach((d, i) => { for (const k of d.list) owner[k] = i; });
    const details = src.details.map(d => ({ ...d, x: OX + d.x * f, y: OY + d.y * f, list: [] }));

    const map = new Int32Array(N);   // canvas pixel -> picture pixel
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let u = (x - OX) / f, v = (y - OY) / f;
        const dx = Math.max(-u, u - sw, 0), dy = Math.max(-v, v - sh, 0);
        if (dx || dy) {
          const amp = Math.min(1, Math.hypot(dx, dy) / (0.35 * size)) * 0.5 * size;
          const nx = (u / size) * 2.2, ny = (v / size) * 2.2;
          u += (warpX(nx, ny) - 0.5) * 2 * amp;
          v += (warpY(nx + 31, ny + 17) - 0.5) * 2 * amp;
        }
        const sk = fold(Math.floor(v), sh) * sw + fold(Math.floor(u), sw);
        const k = y * W + x;
        map[k] = sk;
        // Small objects stay where they are in the picture, they are not copied.
        if (!dx && !dy && owner[sk] >= 0) details[owner[sk]].list.push(k);
      }
    }
    const resample = p => {
      const out = new p.constructor(N);
      for (let k = 0; k < N; k++) out[k] = p[map[k]];
      return out;
    };
    const toCanvas = sk => {
      const x = Math.min(W - 1, Math.max(0, Math.round(OX + (sk % sw + 0.5) * f - 0.5)));
      const y = Math.min(H - 1, Math.max(0, Math.round(OY + (((sk / sw) | 0) + 0.5) * f - 0.5)));
      return y * W + x;
    };
    return {
      ...src,
      width: W, height: H,
      pixels: src.pixels.map(resample),
      cover: resample(src.cover),
      tone: resample(src.tone),
      canopy: resample(src.canopy),
      contours: src.contours.map(chain => chain.map(({ k, t }) => ({ k: toCanvas(k), t }))),
      details: details.filter(d => d.list.length)
    };
  }

  function initScene() {
    cover = scene.cover;
    tone = scene.tone;
    reserved = new Uint8Array(W * H);
    let wooded = 0;
    for (let k = 0; k < scene.canopy.length; k++) wooded += scene.canopy[k];
    canopyShare = wooded / (W * H) / 0.3;   // the estate is about 30 % woodland

    // Nuclei on a few random outlines, aligned with them, plus loose ones.
    const nuclei = [];
    for (let i = 0; i < 5 && scene.contours.length; i++) {
      const { k, t } = pick(pick(scene.contours));
      nuclei.push({ x: k % W, y: (k / W) | 0, a: t });
    }
    const loose = Math.round((3 + ((random() * 4) | 0)) * A);
    for (let i = 0; i < loose; i++) nuclei.push({ x: random() * W, y: random() * H, a: rand(0, 90) });

    schedule = [];
    if (layers.contours) {
      for (const chain of scene.contours) {
        schedule.push({ step: rand(PATHS_START, 700), draw: () => paths.push(new Contour(chain)) });
      }
    }
    if (layers.details) {
      for (const d of scene.details) {
        schedule.push({ step: rand(BUILDINGS_START, 1700), draw: () => growDetail(d) });
      }
    }
    schedule.sort((a, b) => a.step - b.step);
    return nuclei;
  }

  function plantNuclei(nuclei) {
    for (const n of nuclei) {
      for (let i = 0; i < 4; i++) {
        const t = n.a + i * 90 + rand(-2, 2);
        grid[(n.y | 0) * W + (n.x | 0)] = t | 0;
        spawn({ x: n.x, y: n.y, t });
      }
    }
  }

  // The countryside around the estate, at photo px (px, py) outside it: near
  // the estate its own lands carry on, further out the Sierra Morena monte,
  // dry pasture, meadows and sown fields come and go following slow noise.
  function makeSurroundings() {
    const woods = createNoise(random), soil = createNoise(random), reach = createNoise(random);
    return (px, py) => {
      const dx = Math.max(-px, px - IMG_W, 0), dy = Math.max(-py, py - IMG_H, 0);
      const dist = Math.hypot(dx, dy);
      if (dist < 240 * reach(px * 0.006, py * 0.006)) {
        const edge = coverAt(Math.min(0.999, Math.max(0, px / IMG_W)), Math.min(0.999, Math.max(0, py / IMG_H)));
        // Sand yards and lawns belong to the farmstead: they do not spill over.
        if (edge !== COVER_ID.sand && edge !== COVER_ID.lawn) return edge;
      }
      const w = woods(px * 0.0024, py * 0.0024), s = soil(px * 0.0035 + 50, py * 0.0035 + 50);
      if (w > 0.55) return COVER_ID.wood;
      if (s > 0.6) return COVER_ID.field;
      if (s < 0.4 || w > 0.5) return COVER_ID.dry;
      return COVER_ID.meadow;
    };
  }

  // A few farmhouses on open land around the estate, each of one or two buildings.
  function placeCortijos() {
    const out = [];
    const wanted = Math.min(12, Math.round((A - 1) * 2.5));
    for (let tries = 0; tries < 400 && out.length < wanted; tries++) {
      const x = random() * W, y = random() * H;
      const px = (x - OX) / S, py = (y - OY) / S;
      if (px > -80 && px < IMG_W + 80 && py > -80 && py < IMG_H + 80) continue;
      if (x < 40 * S || y < 40 * S || x > W - 40 * S || y > H - 40 * S) continue;
      if (cover[(y | 0) * W + (x | 0)] === COVER_ID.wood) continue;
      if (out.some(b => Math.hypot(b.x - px, b.y - py) < 320)) continue;
      const a = rand(-40, 40), c = pick(CORTIJO_ROOFS);
      const main = { x: px, y: py, w: rand(60, 120), d: rand(36, 55), a, roof: 'gable', c };
      out.push(main);
      if (random() < 0.6) {
        // A barn or a shed at a right angle, next to the house.
        const off = (main.w / 2 + rand(25, 40)) * (random() < 0.5 ? 1 : -1);
        out.push({ x: px + off * Math.cos(a * DEG), y: py + off * Math.sin(a * DEG),
                   w: rand(30, 55), d: rand(28, 40), a: a + 90, roof: random() < 0.3 ? 'flat' : 'gable',
                   c: random() < 0.5 ? c : pick(CORTIJO_ROOFS), barn: true });
      }
    }
    return out;
  }

  function buildMaps() {
    cover = new Uint8Array(W * H);
    tone = new Float32Array(W * H);
    const p1 = rand(0, 10), p2 = rand(0, 10);
    const around = framed ? makeSurroundings() : null;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const u = (x - OX) / EW, v = (y - OY) / EH;
        const c = !around || (u >= 0 && u < 1 && v >= 0 && v < 1)
          ? coverAt(u, v)
          : around((x - OX) / S, (y - OY) / S);
        cover[k] = c;
        // Low-frequency variation plus grain, and mowing stripes in the field.
        let f = 1 + 0.07 * Math.sin(x * 0.02 + p1) * Math.sin(y * 0.017 + p2);
        if (c === COVER_ID.field) f += 0.07 * Math.sin((x * 0.9 - y * 0.35) * 0.22);
        if (c === COVER_ID.dry) f += 0.05 * Math.sin((x * 0.5 + y) * 0.08);
        tone[k] = f;
      }
    }
    // Keep woodland and garden trees off building footprints and the pool.
    reserved = new Uint8Array(W * H);
    const reserve = f => forRect(X(f.x), Y(f.y), f.a, f.w * S / 2 + 4 * S, f.d * S / 2 + 4 * S, (x, y) => {
      if (x >= 0 && y >= 0 && x < W && y < H) reserved[y * W + x] = 1;
    });
    cortijos = framed ? placeCortijos() : [];
    if (layers.buildings) {
      BUILDINGS.forEach(reserve);
      reserve(POOL);
      PANELS.forEach(reserve);
      cortijos.forEach(reserve);
    }
  }

  function init() {
    framed = !scene && o.height > 0;
    const sceneFramed = Boolean(scene) && o.height > 0;
    if (sceneFramed) {
      W = canvas.width = Math.round(o.width);
      H = canvas.height = Math.round(o.height);
      const i = { top: 0, right: 0, bottom: 0, left: 0, ...o.inset };
      const fw = Math.max(40, W - i.left - i.right), fh = Math.max(40, H - i.top - i.bottom);
      const f = Math.min(fw / o.scene.width, fh / o.scene.height);
      EW = o.scene.width * f;
      EH = o.scene.height * f;
      OX = i.left + (fw - EW) / 2;
      OY = i.top + (fh - EH) / 2;
      S = Math.sqrt((EW * EH) / (IMG_W * IMG_H));
      scene = frameScene(o.scene, f);
    } else if (scene) {
      W = canvas.width = scene.width;
      H = canvas.height = scene.height;
      S = Math.sqrt((W * H) / (IMG_W * IMG_H));   // same element size for the same area
    } else if (framed) {
      W = canvas.width = Math.round(o.width);
      H = canvas.height = Math.round(o.height);
      const i = { top: 0, right: 0, bottom: 0, left: 0, ...o.inset };
      const fw = Math.max(40, W - i.left - i.right), fh = Math.max(40, H - i.top - i.bottom);
      S = Math.min(fw / IMG_W, fh / IMG_H);
    } else {
      S = o.width / IMG_W;
      W = canvas.width = Math.round(o.width);
      H = canvas.height = Math.round(IMG_H * S);
    }
    if (!sceneFramed) {
      EW = framed ? IMG_W * S : W;
      EH = framed ? IMG_H * S : H;
      OX = OY = 0;
      if (framed) {
        const i = { top: 0, right: 0, bottom: 0, left: 0, ...o.inset };
        OX = i.left + (W - i.left - i.right - EW) / 2;
        OY = i.top + (H - i.top - i.bottom - EH) / 2;
      }
    }
    // Lines, trees and flowers grow in proportion to the land to cover.
    A = framed || sceneFramed ? Math.min(6, (W * H) / (EW * EH)) : 1;
    crackLimit = Math.round(o.maxCracks * A);

    img = ctx.createImageData(W, H);
    buf = new Float32Array(W * H * 4).fill(255);
    if (o.background) {
      const bg = hex(o.background);
      for (let i = 0; i < buf.length; i++) if (i % 4 < 3) buf[i] = bg[i % 4];
    }
    grid = new Float32Array(W * H).fill(EMPTY);
    protect = new Uint8Array(W * H);
    if (!scene) buildMaps();

    cracks = [];
    paths = [];
    sprites = [];
    stepCount = 0;
    stepBudget = 0;
    gardenTrees = Math.round(70 * o.treeDensity);
    treeBudget = 0;
    woodTrees = 900; // steps of woodland planting
    pineA = rand(0, 10); pineB = rand(0, 10);
    jaraLeft = Math.round(JARA_COUNT * o.treeDensity * A);
    if (scene) {
      plantNuclei(initScene());
      return;
    }
    flowerFields = makeFlowerFields();

    // Cracks grow from a random few of the buildings, aligned with them, like
    // field boundaries laid out from the farmstead, plus nuclei at random
    // places and angles in the open land: the line work differs on every run.
    const fromBuildings = shuffle(BUILDINGS)
      .slice(0, 2 + ((random() * 3) | 0))
      .map(b => ({ x: X(b.x), y: Y(b.y), a: b.a }));
    const loose = [], looseCount = 2 + ((random() * 4) | 0);
    for (let tries = 0; tries < 200 * A && loose.length < looseCount * A; tries++) {
      const x = random() * W, y = random() * H;
      if (cover[(y | 0) * W + (x | 0)] === COVER_ID.wood) continue;
      loose.push({ x, y, a: rand(0, 90) });
    }
    // Around the estate, the farmhouses lay out their own field boundaries.
    const fromCortijos = cortijos.filter(b => !b.barn && random() < 0.6).map(b => ({ x: X(b.x), y: Y(b.y), a: b.a }));
    const nuclei = fromBuildings.concat(loose, fromCortijos);
    plantNuclei(nuclei);

    // Timeline of the man-made features, in simulation steps.
    schedule = [];
    const at = (layer, step, draw) => { if (layers[layer]) schedule.push({ step, draw }); };
    const box = f => boxGrowth(X(f.x), Y(f.y), f.a, f.w * S / 2, f.d * S / 2);
    PATHS.forEach((p, i) => at('paths', PATHS_START + i * 25, () => paths.push(new Track(p))));
    at('garden', BUILDINGS_START - 60, () =>
      grow(radial(X(POND.x), Y(POND.y)), POOL_GROWTH, () => drawPond(POND)));
    HEDGES.forEach((h, i) => at('garden', BUILDINGS_START - 40 + i * 20, () => {
      const [a, b] = [h[0], h[h.length - 1]];
      grow(sweep(X(a[0]), Y(a[1]), X(b[0]), Y(b[1])), HEDGE_GROWTH, () => drawHedge(h));
    }));
    BUILDINGS.forEach((b, i) => at('buildings', BUILDINGS_START + i * BUILDING_INTERVAL, () =>
      grow(box(b), BUILDING_GROWTH, () => drawBuilding(b))));
    cortijos.forEach(b => at('buildings', BUILDINGS_START + rand(0, BUILDINGS.length * BUILDING_INTERVAL), () =>
      grow(box(b), BUILDING_GROWTH, () => drawBuilding(b))));
    const after = BUILDINGS_START + BUILDINGS.length * BUILDING_INTERVAL;
    at('buildings', after, () => grow(box(POOL), POOL_GROWTH, () => drawPool(POOL)));
    PANELS.forEach((p, i) => at('buildings', after + 20 + i * 20, () => {
      const ux = Math.cos(p.a * DEG) * p.w * S / 2, uy = Math.sin(p.a * DEG) * p.w * S / 2;
      grow(sweep(X(p.x) - ux, Y(p.y) - uy, X(p.x) + ux, Y(p.y) + uy), POOL_GROWTH, () => drawPanels(p));
    }));
    PALMS.forEach((p, i) => at('garden', after + 60 + i * 12, () =>
      grow(radial(X(p[0]), Y(p[1])), PALM_GROWTH, () => drawPalm(p))));
    CARS.forEach((c, i) => at('buildings', after + 150 + i * 15, () =>
      grow(radial(X(c.x), Y(c.y)), SMALL_GROWTH, () => drawCar(c))));
    TANKS.forEach(([x, y], i) => at('buildings', after + 40 + i * 5, () =>
      grow(radial(X(x), Y(y)), SMALL_GROWTH, () => disc(X(x), Y(y), 9 * S, [236, 234, 228], 0.95))));
    schedule.sort((a, b) => a.step - b.step);
  }

  function flush() {
    const d = img.data;
    for (let i = 0; i < d.length; i++) d[i] = buf[i];
    ctx.putImageData(img, 0, 0);
  }

  function simulate() {
    for (let i = 0; i < cracks.length; i++) cracks[i].move();
    if (scene) {
      if (layers.trees && stepCount > 200) plantCanopy();
    } else if (layers.trees) {
      plantWoodTrees();
      if (stepCount > 200) plantGardenTree();
      if (stepCount > JARA_START) plantJara();
    }
    if (!scene && layers.flowers && stepCount > FLOWERS_START) plantFlowers();
    paths = paths.filter(p => p.step());
    sprites = sprites.filter(s => s.step());
    while (schedule.length && schedule[0].step <= stepCount) schedule.shift().draw();
    stepCount++;
  }

  // ---------------------------------------------------------- playback

  const FAST_BUDGET = 12;  // ms of simulation per frame while skipping to the end
  let rafId = null, running = false, fast = false, destroyed = false, last = 0;

  function reset() {
    seed = o.seed ?? Math.floor(Math.random() * 1e9);
    random = createRandom(seed);
    init();
    flush();
  }

  function schedulePlayback() {
    if (!running || destroyed || rafId !== null) return;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = null;
    const done = () => stepCount >= o.maxSteps;
    if (fast) {
      const until = performance.now() + FAST_BUDGET;
      while (!done() && performance.now() < until) simulate();
      if (done()) flush();
    } else {
      // Time-based, so it runs equally fast on 60 and 120 Hz screens; long gaps
      // (a background tab) are not made up for.
      stepBudget += Math.min(100, Math.max(0, now - last)) / 1000 * o.stepsPerSecond;
      last = now;
      if (stepBudget >= 1) {
        for (; stepBudget >= 1 && !done(); stepBudget--) simulate();
        flush();
      }
    }
    o.onProgress?.(Math.min(1, stepCount / o.maxSteps));
    if (done()) {
      running = fast = false;
      o.onFinish?.();
      return;
    }
    rafId = requestAnimationFrame(frame);
  }

  function pause() {
    running = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  function start() {
    if (stepCount >= o.maxSteps) return;
    running = true;
    schedulePlayback();
  }

  configure({});
  reset();

  return {
    start,                                   // starts or resumes
    pause,
    finish() { fast = true; start(); },      // skips to the finished picture
    // Starts over, optionally with changed options.
    restart(changes = {}) {
      pause();
      fast = false;
      configure(changes);
      reset();
      start();
    },
    destroy() { pause(); destroyed = true; },
    get seed() { return seed; },             // the seed in use, to repeat a picture
    get running() { return running; },
    get finished() { return stepCount >= o.maxSteps; }
  };
}
