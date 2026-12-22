// Coral Sunway circuit geometry: closed Catmull-Rom spline, curbs, racing line,
// Canyon Cove wooden shortcut, boost pads, item box rows, and sunlit coastal props.

import { WORLD_BOUNDS } from './config.js';

const CONTROL_POINTS = [
  { x: 1120, y: 470 },
  { x: 1580, y: 458 },
  { x: 2040, y: 475 },
  { x: 2470, y: 585 },
  { x: 2660, y: 890 },
  { x: 2515, y: 1215 },
  { x: 2145, y: 1345 },
  { x: 2210, y: 1675 },
  { x: 1755, y: 1795 },
  { x: 1235, y: 1745 },
  { x: 745, y: 1625 },
  { x: 615, y: 1230 },
  { x: 925, y: 970 },
  { x: 765, y: 620 },
];

export const TRACK_HALF_WIDTH = 108;
export const CURB_WIDTH = 16;
export const SHORTCUT_HALF_WIDTH = 48;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function sampleTrackSpline(points, samplesPerSegment = 24) {
  const raw = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let s = 0; s < samplesPerSegment; s++) {
      raw.push(catmullRomPoint(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }

  const samples = [];
  let totalLength = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const curr = raw[i];
    const next = raw[(i + 1) % raw.length];
    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const mag = Math.hypot(tx, ty) || 1;
    const ux = tx / mag;
    const uy = ty / mag;
    // Outward/right normal for clockwise loop
    const nx = -uy;
    const ny = ux;
    const angle = Math.atan2(uy, ux);
    // Approximate curvature for optimal racing line bias
    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const cross = ax * by - ay * bx;
    const segProd = (Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1;
    const curvature = cross / segProd;

    samples.push({
      index: i,
      x: curr.x,
      y: curr.y,
      tx: ux,
      ty: uy,
      nx,
      ny,
      angle,
      curvature,
      s: totalLength,
      progress: 0,
    });
  }
  const closing = Math.hypot(raw[0].x - raw[raw.length - 1].x, raw[0].y - raw[raw.length - 1].y);
  totalLength += closing;

  for (let i = 0; i < samples.length; i++) {
    samples[i].progress = samples[i].s / totalLength;
  }

  // Smooth curvature to derive the optimal apex-hugging racing line offset
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    const win = 8;
    for (let k = -win; k <= win; k++) {
      sum += samples[(i + k + samples.length) % samples.length].curvature;
    }
    const avgCurve = sum / (win * 2 + 1);
    const idealOffset = Math.max(-58, Math.min(58, avgCurve * 1900));
    samples[i].idealOffset = idealOffset;
    samples[i].idealX = samples[i].x + samples[i].nx * idealOffset;
    samples[i].idealY = samples[i].y + samples[i].ny * idealOffset;
  }

  return { samples, totalLength };
}

function sampleOpenPath(controlPts, steps = 40) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const inv = 1 - t;
    // Cubic Bezier for crisp smooth boardwalk bridge
    const [p0, p1, p2, p3] = controlPts;
    const x =
      inv * inv * inv * p0.x +
      3 * inv * inv * t * p1.x +
      3 * inv * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      inv * inv * inv * p0.y +
      3 * inv * inv * t * p1.y +
      3 * inv * t * t * p2.y +
      t * t * t * p3.y;
    pts.push({ x, y });
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    out.push({
      x: pts[i].x,
      y: pts[i].y,
      tx: dx / len,
      ty: dy / len,
      nx: -dy / len,
      ny: dx / len,
      angle: Math.atan2(dy, dx),
      t: i / (pts.length - 1),
    });
  }
  return out;
}

export function pointAtProgress(track, progress) {
  const wrapped = ((progress % 1) + 1) % 1;
  const idx = Math.floor(wrapped * track.samples.length) % track.samples.length;
  return track.samples[idx];
}

export function buildCoralSunwayTrack() {
  const { samples, totalLength } = sampleTrackSpline(CONTROL_POINTS, 26);

  // Start/finish line sits cleanly at progress ~0.095 (middle of north coastal straight heading East)
  const startProgress = 0.088;
  const startSample = samples[Math.floor(startProgress * samples.length)];

  // Re-zero progress so progress 0.0 is the Start/Finish line!
  const startIdx = startSample.index;
  const orderedSamples = [];
  for (let i = 0; i < samples.length; i++) {
    const src = samples[(startIdx + i) % samples.length];
    orderedSamples.push({
      ...src,
      index: i,
      progress: i / samples.length,
    });
  }

  // Canyon Cove Cutoff shortcut: connects southwest approach (progress ~0.61) to west exit (progress ~0.78)
  const entryRef = orderedSamples[Math.floor(0.605 * orderedSamples.length)];
  const exitRef = orderedSamples[Math.floor(0.775 * orderedSamples.length)];
  const shortcutStart = {
    x: entryRef.x + entryRef.nx * (TRACK_HALF_WIDTH * 0.72),
    y: entryRef.y + entryRef.ny * (TRACK_HALF_WIDTH * 0.72),
  };
  const shortcutEnd = {
    x: exitRef.x + exitRef.nx * (TRACK_HALF_WIDTH * 0.70),
    y: exitRef.y + exitRef.ny * (TRACK_HALF_WIDTH * 0.70),
  };
  const shortcutCtrl1 = {
    x: shortcutStart.x - 125,
    y: shortcutStart.y - 120,
  };
  const shortcutCtrl2 = {
    x: shortcutEnd.x + 115,
    y: shortcutEnd.y + 150,
  };
  const shortcutSamples = sampleOpenPath(
    [shortcutStart, shortcutCtrl1, shortcutCtrl2, shortcutEnd],
    44,
  );

  // Boost pads inlaid on main road + one golden pad inside the Canyon Cove Cutoff
  const boostPadSpecs = [
    { progress: 0.16, offset: -18 },
    { progress: 0.35, offset: 22 },
    { progress: 0.54, offset: -14 },
    { progress: 0.85, offset: 14 },
  ];
  const boostPads = boostPadSpecs.map((spec, idx) => {
    const s = orderedSamples[Math.floor(spec.progress * orderedSamples.length)];
    return {
      id: `pad-${idx}`,
      x: s.x + s.nx * spec.offset,
      y: s.y + s.ny * spec.offset,
      angle: s.angle,
      length: 92,
      width: 44,
      isShortcut: false,
    };
  });
  const scMid = shortcutSamples[Math.floor(shortcutSamples.length * 0.45)];
  boostPads.push({
    id: 'pad-shortcut',
    x: scMid.x,
    y: scMid.y,
    angle: scMid.angle,
    length: 98,
    width: 48,
    isShortcut: true,
  });

  // 3 Strategic Item Prism clusters (4 boxes across road width at each row)
  const itemRowProgress = [0.24, 0.50, 0.795];
  const itemBoxes = [];
  let boxId = 0;
  for (const prog of itemRowProgress) {
    const s = orderedSamples[Math.floor(prog * orderedSamples.length)];
    for (const laneOffset of [-62, -21, 21, 62]) {
      itemBoxes.push({
        id: `box-${boxId++}`,
        x: s.x + s.nx * laneOffset,
        y: s.y + s.ny * laneOffset,
        progress: prog,
        respawnTimer: 0,
        bobPhase: boxId * 1.15,
      });
    }
  }
  // Bonus golden Item Prism right at the exit of the shortcut!
  const scBonus = shortcutSamples[Math.floor(shortcutSamples.length * 0.74)];
  itemBoxes.push({
    id: `box-${boxId++}`,
    x: scBonus.x,
    y: scBonus.y,
    progress: 0.73,
    respawnTimer: 0,
    bobPhase: 0.5,
    isBonus: true,
  });

  // Coastal island contour polygon (surrounded by sparkling turquoise sea)
  const islandPolygon = [
    { x: 430, y: 245 },
    { x: 1120, y: 170 },
    { x: 1960, y: 185 },
    { x: 2680, y: 295 },
    { x: 2945, y: 690 },
    { x: 2920, y: 1290 },
    { x: 2635, y: 1825 },
    { x: 2040, y: 2045 },
    { x: 1210, y: 2030 },
    { x: 525, y: 1890 },
    { x: 315, y: 1410 },
    { x: 365, y: 745 },
  ];

  // Beach sand rim slightly inside island
  const turfPolygon = [
    { x: 545, y: 315 },
    { x: 1160, y: 255 },
    { x: 1945, y: 265 },
    { x: 2575, y: 385 },
    { x: 2810, y: 735 },
    { x: 2775, y: 1225 },
    { x: 2455, y: 1690 },
    { x: 1965, y: 1935 },
    { x: 1230, y: 1925 },
    { x: 615, y: 1785 },
    { x: 435, y: 1365 },
    { x: 485, y: 760 },
  ];

  // Scenic props carefully positioned outside road clearance
  const props = buildScenicProps(orderedSamples, shortcutSamples);

  return {
    samples: orderedSamples,
    totalLength,
    halfWidth: TRACK_HALF_WIDTH,
    curbWidth: CURB_WIDTH,
    shortcutSamples,
    shortcutHalfWidth: SHORTCUT_HALF_WIDTH,
    shortcutEntryProgress: 0.59,
    shortcutExitProgress: 0.785,
    boostPads,
    itemBoxes,
    islandPolygon,
    turfPolygon,
    props,
    bounds: WORLD_BOUNDS,
  };
}

function buildScenicProps(samples, shortcutSamples) {
  const palms = [
    { x: 1280, y: 285, scale: 1.05, rot: 0.2 },
    { x: 1895, y: 290, scale: 1.12, rot: 1.1 },
    { x: 2345, y: 345, scale: 1.0, rot: 2.3 },
    { x: 2785, y: 635, scale: 1.15, rot: 0.8 },
    { x: 2805, y: 1090, scale: 1.08, rot: 1.9 },
    { x: 2555, y: 1515, scale: 1.1, rot: 0.4 },
    { x: 2430, y: 1785, scale: 0.96, rot: 2.7 },
    { x: 1945, y: 1955, scale: 1.14, rot: 1.4 },
    { x: 1475, y: 1935, scale: 1.02, rot: 0.6 },
    { x: 965, y: 1855, scale: 1.16, rot: 2.1 },
    { x: 515, y: 1620, scale: 1.08, rot: 0.9 },
    { x: 445, y: 1120, scale: 1.05, rot: 2.5 },
    { x: 525, y: 625, scale: 1.12, rot: 1.7 },
    { x: 895, y: 315, scale: 1.0, rot: 0.3 },
    // Infield palm clusters
    { x: 1460, y: 785, scale: 1.18, rot: 0.5 },
    { x: 1565, y: 845, scale: 0.95, rot: 2.2 },
    { x: 1965, y: 865, scale: 1.14, rot: 1.2 },
    { x: 2085, y: 955, scale: 0.92, rot: 2.8 },
    { x: 1650, y: 1295, scale: 1.16, rot: 0.9 },
    { x: 1745, y: 1385, scale: 0.94, rot: 2.0 },
    { x: 1215, y: 1120, scale: 1.12, rot: 1.5 },
    { x: 1110, y: 1440, scale: 1.04, rot: 0.7 },
    { x: 855, y: 1440, scale: 0.96, rot: 2.4 },
  ];

  // Filter any palm that accidentally gets too close to track or shortcut
  const safePalms = palms.filter((p) => {
    for (let i = 0; i < samples.length; i += 4) {
      if (Math.hypot(p.x - samples[i].x, p.y - samples[i].y) < TRACK_HALF_WIDTH + 48) return false;
    }
    for (let i = 0; i < shortcutSamples.length; i += 2) {
      if (Math.hypot(p.x - shortcutSamples[i].x, p.y - shortcutSamples[i].y) < SHORTCUT_HALF_WIDTH + 44) return false;
    }
    return true;
  });

  // Festive coastal grandstands facing the Start/Finish straight and southern bay
  const grandstands = [
    { x: 1415, y: 256, angle: 0.0, width: 245, depth: 62, roofColor: '#ff4d5a', label: 'SOLARIS' },
    { x: 1735, y: 258, angle: 0.02, width: 215, depth: 62, roofColor: '#00a8e8', label: 'AERO GP' },
    { x: 1545, y: 644, angle: Math.PI, width: 210, depth: 56, roofColor: '#ffb703', label: 'SUNWAVE' },
    { x: 1680, y: 1948, angle: Math.PI, width: 235, depth: 60, roofColor: '#00c46a', label: 'CORAL BAY' },
  ];

  // Terracotta canyon boulders framing the Cove Cutoff (automatically filtered clear of road & boardwalk)
  const rawBoulders = [
    { x: 1365, y: 1465, rx: 44, ry: 32, rot: 0.3 },
    { x: 1235, y: 1185, rx: 48, ry: 35, rot: -0.4 },
    { x: 1140, y: 1440, rx: 38, ry: 28, rot: 0.5 },
    { x: 1855, y: 1125, rx: 42, ry: 30, rot: -0.2 },
    { x: 2315, y: 925, rx: 44, ry: 32, rot: 0.4 },
  ];

  const boulders = rawBoulders.filter((b) => {
    const pad = Math.max(b.rx, b.ry) + 18;
    for (let i = 0; i < samples.length; i += 3) {
      if (Math.hypot(b.x - samples[i].x, b.y - samples[i].y) < TRACK_HALF_WIDTH + CURB_WIDTH + pad) return false;
    }
    for (let i = 0; i < shortcutSamples.length; i += 2) {
      if (Math.hypot(b.x - shortcutSamples[i].x, b.y - shortcutSamples[i].y) < SHORTCUT_HALF_WIDTH + 18 + pad) return false;
    }
    return true;
  });

  // Colorful striped beach umbrellas near the coastline
  const umbrellas = [
    { x: 2770, y: 1445, r: 22, c1: '#ff4d6d', c2: '#fffdf7' },
    { x: 2675, y: 1575, r: 20, c1: '#00b4d8', c2: '#fffdf7' },
    { x: 2565, y: 1715, r: 22, c1: '#ffb703', c2: '#fffdf7' },
    { x: 2295, y: 1885, r: 21, c1: '#8338ec', c2: '#fffdf7' },
    { x: 645, y: 1795, r: 22, c1: '#fb5607', c2: '#fffdf7' },
    { x: 465, y: 1495, r: 20, c1: '#06d6a0', c2: '#fffdf7' },
  ];

  // Coastal lighthouse on the eastern headland
  const lighthouse = { x: 2835, y: 845, radius: 32 };

  // Sailboats drifting gently in the turquoise sea around the island
  const boats = [
    { x: 255, y: 420, angle: 0.6, color: '#ff4d6d' },
    { x: 2990, y: 420, angle: 2.3, color: '#ffb703' },
    { x: 3010, y: 1620, angle: -2.1, color: '#ffffff' },
    { x: 215, y: 1785, angle: -0.5, color: '#06d6a0' },
    { x: 1540, y: 75, angle: 0.15, color: '#ff7b00' },
  ];

  // Infield turquoise lagoon pond for rich visual landmarking
  const lagoon = { x: 1640, y: 1030, rx: 175, ry: 105, rot: -0.18 };

  return { palms: safePalms, grandstands, boulders, umbrellas, lighthouse, boats, lagoon };
}

export function projectPointOntoTrack(track, x, y, hintIndex = -1) {
  const samples = track.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex >= 0 && hintIndex < n) {
    const windowRadius = 26;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - samples[idx].x;
      const dy = y - samples[idx].y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
  }

  // Fallback full scan if far from hint (e.g. shortcut jump or initial placement)
  if (bestDistSq > 260 * 260) {
    for (let i = 0; i < n; i++) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }

  const s = samples[bestIdx];
  const dx = x - s.x;
  const dy = y - s.y;
  const signedOffset = dx * s.nx + dy * s.ny;
  return {
    sample: s,
    index: bestIdx,
    distance: Math.sqrt(bestDistSq),
    signedOffset,
    progress: s.progress,
  };
}

export function projectPointOntoShortcut(track, x, y) {
  const pts = track.shortcutSamples;
  let bestDistSq = Infinity;
  let best = pts[0];
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i].x;
    const dy = y - pts[i].y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = pts[i];
    }
  }
  return { sample: best, distance: Math.sqrt(bestDistSq) };
}

export function evaluateSurfaceAt(track, x, y, hintIndex = -1) {
  const proj = projectPointOntoTrack(track, x, y, hintIndex);
  const sc = projectPointOntoShortcut(track, x, y);

  if (sc.distance <= track.shortcutHalfWidth) {
    return { surface: 'shortcut', projection: proj, shortcut: sc };
  }
  if (proj.distance <= track.halfWidth) {
    return { surface: 'road', projection: proj, shortcut: sc };
  }
  if (proj.distance <= track.halfWidth + track.curbWidth) {
    return { surface: 'curb', projection: proj, shortcut: sc };
  }
  if (sc.distance <= track.shortcutHalfWidth + 45) {
    return { surface: 'sand', projection: proj, shortcut: sc };
  }
  return { surface: 'grass', projection: proj, shortcut: sc };
}
