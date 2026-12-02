// The Ember Circuit: a closed-loop ribbon with a hairpin, an S-curve and a
// long start straight. The centreline is a Catmull-Rom spline through control
// points, sampled into a polyline; progress is distance along that polyline,
// so lap, position and AI steering all share one measure.

import { TRACK } from './config.js';

/** Control points of the loop, clockwise from the start straight (y grows downward). */
const CONTROL = [
  [350, 1450], [1100, 1480], [1950, 1480], [2350, 1400], [2450, 1180],
  [2300, 980], [1950, 1010], [1700, 800], [1400, 980], [1150, 780],
  [850, 640], [500, 660], [320, 900], [300, 1200], [330, 1400],
];

/** Samples per spline segment. */
const SAMPLES_PER_SEGMENT = 40;

/** Small seeded random (mulberry32) so decor is identical every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return pts;
}

/** Rotate the sampled points so index 0 sits on the start straight (near x 700, y 1465). */
function rotateToStart(pts) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const dx = pts[i][0] - 700;
    const dy = pts[i][1] - 1465;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return pts.slice(best).concat(pts.slice(0, best));
}

export function buildTrack() {
  const points = rotateToStart(sampleCentreline());
  const count = points.length;
  const cum = new Array(count + 1);
  cum[0] = 0;
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  const halfWidth = TRACK.halfWidth;

  function wrap(d) {
    let v = d % length;
    if (v < 0) v += length;
    return v;
  }

  /** Index of the sample at distance d along the loop. */
  function indexAt(d) {
    const target = wrap(d);
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1) % count;
  }

  function pointAt(d) {
    const i = indexAt(d);
    const j = (i + 1) % count;
    const span = cum[i + 1] - cum[i] || 1;
    const t = (wrap(d) - cum[i]) / span;
    const a = points[i];
    const b = points[j];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function tangentAt(d) {
    const a = pointAt(d - 2);
    const b = pointAt(d + 2);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  }

  function angleAt(d) {
    const t = tangentAt(d);
    return Math.atan2(t[1], t[0]);
  }

  /** Signed curvature near d: positive turns left, from heading change over a window. */
  function curvatureAt(d) {
    const a1 = angleAt(d - 70);
    const a2 = angleAt(d + 70);
    let diff = a2 - a1;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff / 140;
  }

  /** Closest centreline sample to (x, y): distance off the line and progress along it. */
  function nearest(x, y) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return { dist: Math.sqrt(bestDist), progress: cum[best], index: best };
  }

  function isOnTrack(x, y) {
    return nearest(x, y).dist <= halfWidth;
  }

  return {
    points, cum, length, halfWidth,
    wrap, pointAt, tangentAt, angleAt, curvatureAt, nearest, isOnTrack,
  };
}

/**
 * Trackside decor, placed once from a fixed seed: grandstands along the start
 * straight, trees clear of the ribbon, and tyre stacks at the hairpin.
 * Each entry is { kind, x, y, r, rot } and never moves.
 */
export function buildDecor(track, seed) {
  const rng = mulberry32(seed);
  const decor = [];
  // Grandstand: a long block above the start straight.
  decor.push({ kind: 'stand', x: 1150, y: 1330, r: 0, rot: 0 });
  decor.push({ kind: 'stand', x: 1750, y: 1330, r: 0, rot: 0 });
  // Tyre stacks guarding the hairpin outside.
  for (let i = 0; i < 5; i += 1) {
    const p = track.pointAt(track.length * 0.30 + i * 46);
    const t = track.tangentAt(track.length * 0.30 + i * 46);
    decor.push({ kind: 'tyres', x: p[0] + t[1] * 96, y: p[1] - t[0] * 96, r: 14, rot: rng() * 3 });
  }
  // Trees scattered on the infield and outside, never on the ribbon.
  let placed = 0;
  let tries = 0;
  while (placed < 46 && tries < 600) {
    tries += 1;
    const x = 180 + rng() * 2240;
    const y = 180 + rng() * 1440;
    if (track.nearest(x, y).dist < 150) continue;
    decor.push({ kind: 'tree', x, y, r: 13 + rng() * 12, rot: rng() * 3 });
    placed += 1;
  }
  // Patches of lighter grass.
  for (let i = 0; i < 14; i += 1) {
    decor.push({ kind: 'patch', x: 200 + rng() * 2200, y: 200 + rng() * 1400, r: 60 + rng() * 110, rot: 0 });
  }
  return decor;
}
