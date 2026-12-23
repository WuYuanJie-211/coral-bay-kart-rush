// Coral Bay 1,020 m seaside circuit spline: 10-point closed Catmull-Rom curve resampled
// every 4 m (255 segments), with curvature, elevation, sectors, Cove Cutoff shortcut,
// 4 rainbow item-box rows (s = 140, 310, 560, 820), boost pads, and coastal props.

import { TRACK_CONFIG } from './config.js';

// 10-point coastal circuit control polygon shaped for Sector A sweeper, Sector B palm chicane,
// Sector C cliffside hairpin + long pier finish straight.
const SPLINE_CONTROL_POINTS = [
  { x: 0, y: 0 },
  { x: 140, y: 0 },
  { x: 255, y: 38 },
  { x: 315, y: 145 },
  { x: 252, y: 242 },
  { x: 162, y: 230 },
  { x: 102, y: 302 },
  { x: -12, y: 318 },
  { x: -112, y: 235 },
  { x: -122, y: 68 },
];

function catmullRom(p0, p1, p2, p3, t) {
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

function buildUniformSpline(points, segmentCount, targetLengthM) {
  const dense = [];
  const n = points.length;
  const sub = 40;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < sub; k++) {
      dense.push(catmullRom(p0, p1, p2, p3, k / sub));
    }
  }

  const cum = [0];
  let rawLen = 0;
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    rawLen += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(rawLen);
  }

  const scale = targetLengthM / rawLen;
  const resampled = [];
  let cursor = 0;
  for (let i = 0; i < segmentCount; i++) {
    const wantRaw = (i / segmentCount) * rawLen;
    while (cursor < dense.length - 1 && cum[cursor + 1] < wantRaw) cursor++;
    const segLen = Math.max(1e-6, cum[cursor + 1] - cum[cursor]);
    const frac = (wantRaw - cum[cursor]) / segLen;
    const a = dense[cursor];
    const b = dense[(cursor + 1) % dense.length];
    resampled.push({
      x: (a.x + (b.x - a.x) * frac) * scale,
      y: (a.y + (b.y - a.y) * frac) * scale,
    });
  }
  return resampled;
}

// Analytical sector curvature & gentle seaside hill elevation matching the 3 iconic sectors
function sectorProfileAtS(s) {
  // Sector A (0..340): Start straight (0..155) + fast right sweeper R~55m (160..300)
  // Sector B (340..640): Palm chicane L R~30m (355..445) + 60m link + R R~28m (505..605) with Cove Cutoff shortcut!
  // Sector C (640..1020): Cliffside hairpin R~18m (700..800, apex 750) + long pier finish straight (800..1020)
  let curvature = 0;
  let elevation = 0;
  let sector = 'A';

  if (s >= 155 && s <= 305) {
    const u = Math.sin(((s - 155) / 150) * Math.PI);
    curvature = 0.0175 * u; // Right sweeper R ~ 57m
    elevation = 1.6 * u;
  } else if (s >= 345 && s <= 445) {
    const u = Math.sin(((s - 345) / 100) * Math.PI);
    curvature = -0.031 * u; // Palm chicane Left R ~ 32m
    elevation = 2.4 * u;
  } else if (s >= 505 && s <= 610) {
    const u = Math.sin(((s - 505) / 105) * Math.PI);
    curvature = 0.034 * u; // Palm chicane Right R ~ 29m (Cove Cutoff bypass!)
    elevation = 1.9 * u;
  } else if (s >= 695 && s <= 802) {
    const u = Math.sin(((s - 695) / 107) * Math.PI);
    curvature = 0.052 * u; // Cliffside hairpin R ~ 19m, apex 750m
    elevation = 3.2 * u;
  } else if (s > 802) {
    // Gentle drop onto sunlit ocean pier final straight!
    const u = Math.min(1, (s - 802) / 90);
    elevation = (1 - u) * 0.8;
  }

  if (s >= 340 && s < 640) sector = 'B';
  else if (s >= 640) sector = 'C';

  const hasShortcut =
    (s >= TRACK_CONFIG.shortcutStartS && s <= TRACK_CONFIG.shortcutEndS) ||
    (s >= 764 && s <= 832);
  return { curvature, elevation, sector, hasShortcut };
}

export function buildCoralBayTrack() {
  const segLen = TRACK_CONFIG.segmentLength;
  const totalLen = TRACK_CONFIG.lengthMeters;
  const segCount = Math.round(totalLen / segLen); // 255 segments
  const mapPts = buildUniformSpline(SPLINE_CONTROL_POINTS, segCount, totalLen);

  // Compute minimap bounding box
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of mapPts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const segments = [];
  for (let i = 0; i < segCount; i++) {
    const s = i * segLen;
    const prev = mapPts[(i - 1 + segCount) % segCount];
    const curr = mapPts[i];
    const next = mapPts[(i + 1) % segCount];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const mag = Math.hypot(dx, dy) || 1;
    const prof = sectorProfileAtS(s);

    // Visual theme per sector (sea on left, grandstands/cliffs/pier props)
    const props = [];
    // Left side: sunlit palms well clear of road & hero camera
    if (i % 7 === 2 && s < 795 && Math.abs(s - 780) > 18) {
      props.push({ kind: 'palm', side: -1, offset: 12.2 + ((i * 7) % 3) * 0.8, scale: 0.92 + ((i * 3) % 3) * 0.1 });
    }
    if (s >= 804 && i % 4 === 0) {
      props.push({ kind: 'pier_post', side: -1, offset: 9.2, scale: 1.0 });
      props.push({ kind: 'pier_post', side: 1, offset: 9.2, scale: 1.0 });
    }
    if (i % 9 === 5 && s >= 120 && s <= 690) {
      props.push({ kind: 'palm', side: 1, offset: 12.8 + ((i * 5) % 3) * 0.8, scale: 0.92 + ((i * 2) % 3) * 0.1 });
    }
    // Iconic billboards & grandstands matching every visual beat
    if (i === 70 || i === 128 || i === 198) {
      props.push({ kind: 'billboard', side: -1, offset: 11.4, label: i === 70 ? 'CORAL BAY GP' : i === 128 ? 'COVE CUTOFF' : 'COVE CUTOFF', color: i === 70 ? '#FF4D5A' : '#FFD23F' });
    }
    if (i === 12 || i === 72 || i === 236 || i === 248) {
      props.push({ kind: 'grandstand', side: 1, offset: 14.5, roof: i % 2 === 0 ? '#FF4D5A' : '#1FA9E8', label: i === 248 ? 'FINISH STAND' : 'CORAL BAY' });
    }
    if (i === 236 || i === 248) {
      props.push({ kind: 'grandstand', side: -1, offset: 14.5, roof: '#FFD23F', label: 'PIER CLUB' });
    }
    // Cliffside banners & flags on the hairpin right wall (Sector C, 696..804m)
    if (s >= 696 && s <= 804 && i % 4 === 0) {
      props.push({ kind: 'cliff_flag', side: 1, offset: 10.6, color: (i / 4) % 2 === 0 ? '#FF4D5A' : '#FFD23F' });
    }
    if (i === 180) {
      props.push({ kind: 'lighthouse', side: -1, offset: 17.5, scale: 1.15 });
    }
    // Beach umbrellas along Sector A coastal beach
    if (s >= 40 && s <= 320 && i % 10 === 4) {
      props.push({ kind: 'umbrella', side: -1, offset: 14.8, color: i % 20 === 4 ? '#FF5FA2' : '#FFD23F' });
    }

    segments.push({
      index: i,
      s,
      mapX: curr.x,
      mapY: curr.y,
      tx: dx / mag,
      ty: dy / mag,
      nx: -dy / mag,
      ny: dx / mag,
      curvature: prof.curvature,
      elevation: prof.elevation,
      sector: prof.sector,
      hasShortcut: prof.hasShortcut,
      isPier: s >= 800 || s <= 36,
      isCliffRight: s >= 680 && s <= 812,
      props,
    });
  }

  // 4 rows of 5 rainbow Item Boxes at s = 140, 310, 560, 820 (respawn 2.5 s)
  const itemBoxes = [];
  let boxId = 0;
  for (const rowS of TRACK_CONFIG.itemRowPositions) {
    for (let k = 0; k < TRACK_CONFIG.itemBoxesPerRow; k++) {
      const laneX = -4.2 + k * 2.1; // 5 evenly spaced boxes across the 12 m road
      itemBoxes.push({
        id: `box-${boxId++}`,
        s: rowS,
        x: laneX,
        respawnTimer: 0,
        phase: boxId * 0.9,
      });
    }
  }

  // Boost pads (including golden Cove Cutoff shortcut pad at s = 552)
  const boostPads = [
    { id: 'pad-a', s: 215, x: -1.6, width: 2.8, length: 12, isShortcut: false },
    { id: 'pad-shortcut', s: 552, x: 5.4, width: 3.0, length: 14, isShortcut: true },
    { id: 'pad-c', s: 860, x: 1.4, width: 2.8, length: 12, isShortcut: false },
  ];

  return {
    segments,
    segLen,
    totalLen,
    roadHalfWidth: TRACK_CONFIG.roadHalfWidth,
    kerbWidth: TRACK_CONFIG.kerbWidth,
    offroadLimit: TRACK_CONFIG.offroadLimit,
    wallClamp: TRACK_CONFIG.wallClamp,
    itemBoxes,
    boostPads,
    mapBounds: { minX, maxX, minY, maxY },
  };
}

export function wrapS(track, s) {
  const len = track.totalLen;
  return ((s % len) + len) % len;
}

export function sampleTrackAtS(track, s) {
  const ws = wrapS(track, s);
  const f = ws / track.segLen;
  const idx0 = Math.floor(f) % track.segments.length;
  const idx1 = (idx0 + 1) % track.segments.length;
  const t = f - Math.floor(f);
  const a = track.segments[idx0];
  const b = track.segments[idx1];
  return {
    index: idx0,
    s: ws,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
    elevation: a.elevation + (b.elevation - a.elevation) * t,
    mapX: a.mapX + (b.mapX - a.mapX) * t,
    mapY: a.mapY + (b.mapY - a.mapY) * t,
    nx: a.nx,
    ny: a.ny,
    sector: a.sector,
    hasShortcut: a.hasShortcut,
    isPier: a.isPier,
    isCliffRight: a.isCliffRight,
    props: a.props,
  };
}

// Signed shortest distance from sA to sB along the closed loop (positive if B is ahead of A)
export function signedLoopDelta(track, sA, sB) {
  let d = wrapS(track, sB) - wrapS(track, sA);
  const half = track.totalLen * 0.5;
  if (d > half) d -= track.totalLen;
  if (d < -half) d += track.totalLen;
  return d;
}
