// Bright toy-plastic pseudo-3D chase-camera Canvas 2D renderer for Coral Bay Kart Rush.
// Locked palette (#141B34 navy ink, zero pure black), horizon at 38%, 4px/6px silhouette outlines,
// 5 thumbnail-legible HUD clusters (60-72px main digits), minimap, and 8-kart Finish Podium.

import {
  GAME_TITLE_UPPER,
  ITEM_TYPES,
  PALETTE,
  TOTAL_LAPS,
  TRACK_CONFIG,
} from './config.js';
import { sampleTrackAtS, signedLoopDelta, wrapS } from './track.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixHex(hexA, hexB, t) {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, c));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, c));
  const bl = Math.round(lerp(a & 255, b & 255, c));
  return `rgb(${r},${g},${bl})`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawOutlinedText(ctx, text, x, y, fill, strokeWidth = 4, strokeColor = PALETTE.ink) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = strokeColor;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function ordinalSuffix(rank) {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
}

export function createGameRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });

  // Perspective camera parameters calibrated for 1280x720 (scales cleanly to any viewport)
  function getCameraMetrics() {
    const W = canvas.width;
    const H = canvas.height;
    const scaleX = W / 1280;
    const scaleY = H / 720;
    return {
      W,
      H,
      scaleX,
      scaleY,
      horizonY: H * 0.38,
      camHeight: 2.65,
      camBehindM: 6.5,
      fovY: 920 * scaleY,
      fovX: 485 * scaleX,
    };
  }

  function drawSkyAndCoastalHorizon(m, playerS, elapsed) {
    const { W, horizonY, scaleX, scaleY } = m;

    // 1. Bright daylight tropical sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
    skyGrad.addColorStop(0, PALETTE.skyTop);
    skyGrad.addColorStop(0.58, '#9BE6FD');
    skyGrad.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 14);

    // 2. Warm sunlit glow upper-left
    const sunX = W * 0.21;
    const sunY = horizonY * 0.34;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 150 * scaleX);
    sunHalo.addColorStop(0, 'rgba(255, 252, 224, 0.95)');
    sunHalo.addColorStop(0.45, 'rgba(255, 240, 170, 0.42)');
    sunHalo.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 150 * scaleX, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFCE6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34 * scaleX, 0, Math.PI * 2);
    ctx.fill();

    // 3. 4 puffy toy-style sunlit clouds (#FFFFFF with #D6EEFF underside shade)
    const cloudShift = -(playerS * 0.55) % W;
    const clouds = [
      { bx: 0.14, y: 0.28, s: 1.05 },
      { bx: 0.39, y: 0.20, s: 1.25 },
      { bx: 0.67, y: 0.26, s: 1.15 },
      { bx: 0.89, y: 0.18, s: 0.95 },
    ];
    for (const c of clouds) {
      let cx = ((c.bx * W + cloudShift * 0.22) % (W + 260)) - 130;
      if (cx < -130) cx += W + 260;
      const cy = horizonY * c.y;
      const r = 34 * c.s * scaleX;

      ctx.save();
      ctx.translate(cx, cy);
      // Soft cloud underside shade
      ctx.fillStyle = PALETTE.cloudShade;
      drawRoundedRect(ctx, -r * 1.9, -r * 0.2, r * 3.8, r * 1.05, r * 0.52);
      ctx.fill();
      // Puffy bright white domes
      ctx.fillStyle = PALETTE.cloudMain;
      ctx.beginPath();
      ctx.arc(-r * 0.95, 0, r * 0.78, 0, Math.PI * 2);
      ctx.arc(-r * 0.12, -r * 0.38, r * 1.02, 0, Math.PI * 2);
      ctx.arc(r * 0.85, -r * 0.08, r * 0.82, 0, Math.PI * 2);
      ctx.arc(r * 1.4, r * 0.18, r * 0.54, 0, Math.PI * 2);
      ctx.arc(-r * 1.48, r * 0.18, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Distant sunny island headlands & lighthouse silhouette on the horizon
    const ridgeShift = -(playerS * 0.9) % W;
    ctx.fillStyle = '#87DFC8';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 4);
    for (let x = 0; x <= W + 80; x += 64) {
      const wave =
        Math.sin((x - ridgeShift) * 0.0042) * 18 * scaleY +
        Math.sin((x - ridgeShift) * 0.011 + 1.2) * 8 * scaleY;
      ctx.lineTo(x, horizonY - 12 * scaleY - Math.max(0, wave));
    }
    ctx.lineTo(W, horizonY + 4);
    ctx.closePath();
    ctx.fill();

    // 5. Crisp sparkling sea band at horizon
    const seaHorizonGrad = ctx.createLinearGradient(0, horizonY - 6, 0, horizonY + 26 * scaleY);
    seaHorizonGrad.addColorStop(0, PALETTE.seaLight);
    seaHorizonGrad.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = seaHorizonGrad;
    ctx.fillRect(0, horizonY - 4, W, 30 * scaleY);

    // 6. Two soaring white seagulls in the sky
    const gulls = [
      { x: W * 0.30, y: horizonY * 0.52, wing: Math.sin(elapsed * 5.2) * 5 },
      { x: W * 0.62, y: horizonY * 0.44, wing: Math.sin(elapsed * 5.2 + 1.4) * 5 },
    ];
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6 * scaleX;
    ctx.lineCap = 'round';
    for (const g of gulls) {
      ctx.beginPath();
      ctx.moveTo(g.x - 16 * scaleX, g.y + g.wing);
      ctx.quadraticCurveTo(g.x - 7 * scaleX, g.y - 8 * scaleY, g.x, g.y);
      ctx.quadraticCurveTo(g.x + 7 * scaleX, g.y - 8 * scaleY, g.x + 16 * scaleX, g.y + g.wing);
      ctx.stroke();
    }
  }

  function buildRoadProjection(track, player, m) {
    const { W, H, horizonY, camHeight, camBehindM, fovX, fovY } = m;
    const camS = wrapS(track, player.s - camBehindM);
    const baseSeg = sampleTrackAtS(track, camS);
    const camX = player.x * 0.82;
    const camY = baseSeg.elevation + camHeight;

    const segLen = track.segLen;
    const drawSteps = 76; // 304 m view distance
    const slices = [];

    let xCurve = 0;
    let dxCurve = 0;
    const firstFrac = 1 - ((camS % segLen) / segLen);

    for (let i = 0; i <= drawSteps; i++) {
      const z = Math.max(2.4, (i === 0 ? firstFrac : i + firstFrac) * segLen);
      const sWorld = wrapS(track, camS + z);
      const seg = sampleTrackAtS(track, sWorld);
      const scaleX = fovX / z;
      const scaleY = fovY / z;

      const worldX = xCurve - camX;
      const screenX = W * 0.5 + worldX * scaleX;
      const screenY = horizonY + (camY - seg.elevation) * scaleY;
      const roadW = track.roadHalfWidth * scaleX;
      const kerbW = (track.roadHalfWidth + track.kerbWidth) * scaleX;

      slices.push({
        i,
        z,
        s: sWorld,
        segIndex: seg.index,
        screenX,
        screenY: Math.min(H + 80, screenY),
        scaleX,
        scaleY,
        roadW,
        kerbW,
        seg,
      });

      dxCurve += seg.curvature * segLen * 1.15;
      xCurve += dxCurve * segLen;
    }

    return { camS, camX, camY, slices };
  }

  function drawTrapezoid(x1, y1, w1, x2, y2, w2, fill) {
    const yBot = y1 + 1.2;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x1 - w1, yBot);
    ctx.lineTo(x1 + w1, yBot);
    ctx.lineTo(x2 + w2, y2);
    ctx.lineTo(x2 - w2, y2);
    ctx.closePath();
    ctx.fill();
  }

  function drawSideQuad(ax1, ax2, y1, bx1, bx2, y2, fill) {
    const yBot = y1 + 1.2;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(ax1, yBot);
    ctx.lineTo(ax2, yBot);
    ctx.lineTo(bx2, y2);
    ctx.lineTo(bx1, y2);
    ctx.closePath();
    ctx.fill();
  }

  function drawRoadSurface(track, proj, state, m) {
    const { W, H, horizonY } = m;
    const slices = proj.slices;

    // Bright daylight base fill below horizon so ZERO dark void ever shows!
    const baseSea = ctx.createLinearGradient(0, horizonY, 0, H);
    baseSea.addColorStop(0, PALETTE.seaLight);
    baseSea.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = baseSea;
    ctx.fillRect(0, horizonY, W, H - horizonY + 2);

    // Paint NEAR-to-FAR with proper vertical horizon clipping (maxYClip) so crests naturally occlude valleys!
    let maxYClip = H + 40;
    for (let i = 0; i < slices.length - 1; i++) {
      const a = slices[i];
      const b = slices[i + 1];
      if (a.screenY <= b.screenY) continue;
      const yNear = Math.min(maxYClip, a.screenY);
      const yFar = Math.min(maxYClip, b.screenY);
      if (yNear <= yFar) continue;

      const alt = (a.segIndex % 2) === 0;
      const hazeT = Math.min(0.88, Math.pow(a.z / 290, 1.35));

      // 1. Left & Right coastal terrain bands:
      // Left side: sparkling turquoise sea + crisp white foam + golden beach sand!
      // Right side: bright emerald grass (or terracotta cliff wall in Sector C, or sea on Pier straight!)
      const grassCol = mixHex(alt ? PALETTE.grassLight : PALETTE.grassDark, '#BCEFB4', hazeT * 0.6);
      const sandCol = mixHex(alt ? PALETTE.sandLight : PALETTE.sandDark, '#FFF2C2', hazeT * 0.55);
      const seaCol = mixHex(alt ? PALETTE.seaLight : PALETTE.seaDeep, '#B9F2FF', hazeT * 0.55);

      // Fill full horizontal band with bright turquoise sea on left, sunny grass/sea on right
      ctx.fillStyle = seaCol;
      ctx.fillRect(0, yFar, W, yNear - yFar + 1.5);

      if (a.seg.isPier) {
        // Pier straight: wooden pier deck framing the road over sparkling turquoise sea!
        const deckNear = a.kerbW * 1.48;
        const deckFar = b.kerbW * 1.48;
        drawTrapezoid(a.screenX, yNear, deckNear, b.screenX, yFar, deckFar, alt ? PALETTE.boardwalk : PALETTE.boardwalkDark);
      } else {
        // Beach strip on left edge of road (sand + white foam shoreline!)
        const sandOuterNear = a.kerbW * 2.25;
        const sandOuterFar = b.kerbW * 2.25;
        const foamNear = a.kerbW * 2.48;
        const foamFar = b.kerbW * 2.48;
        drawSideQuad(a.screenX - foamNear, a.screenX - sandOuterNear, yNear, b.screenX - foamFar, b.screenX - sandOuterFar, yFar, PALETTE.seaFoam);
        drawSideQuad(a.screenX - sandOuterNear, a.screenX - a.kerbW, yNear, b.screenX - sandOuterFar, b.screenX - b.kerbW, yFar, sandCol);

        // Sunny emerald coastal turf on right side
        drawSideQuad(a.screenX + a.kerbW * 0.9, W + 40, yNear, b.screenX + b.kerbW * 0.9, W + 40, yFar, grassCol);

        // Terracotta cliffside wall along Sector C hairpin right side
        if (a.seg.isCliffRight) {
          const wallNear = a.kerbW * 1.15;
          const wallFar = b.kerbW * 1.15;
          const wallHNear = 4.2 * a.scaleY;
          const wallHFar = 4.2 * b.scaleY;
          ctx.fillStyle = mixHex(alt ? PALETTE.cliffLight : PALETTE.cliffDark, '#FFE0C2', hazeT * 0.45);
          ctx.beginPath();
          ctx.moveTo(a.screenX + wallNear, yNear);
          ctx.lineTo(W + 40, yNear);
          ctx.lineTo(W + 40, yFar - wallHFar);
          ctx.lineTo(b.screenX + wallFar, yFar - wallHFar);
          ctx.lineTo(a.screenX + wallNear, yNear - wallHNear);
          ctx.closePath();
          ctx.fill();
        }
      }

    // 2. Wooden Cove Cutoff shortcut apron branching cleanly on right/inside (wide & clear!)
      if (a.seg.hasShortcut) {
        const scInA = a.screenX + a.kerbW * 0.96;
        const scOutA = a.screenX + a.kerbW * 1.72;
        const scInB = b.screenX + b.kerbW * 0.96;
        const scOutB = b.screenX + b.kerbW * 1.72;
        drawSideQuad(scInA, scOutA, yNear, scInB, scOutB, yFar, alt ? PALETTE.boardwalk : PALETTE.boardwalkDark);
        drawSideQuad(scOutA - Math.max(2, 0.35 * a.scaleX), scOutA, yNear, scOutB - Math.max(1, 0.35 * b.scaleX), scOutB, yFar, PALETTE.hudYellow);
      }

      // 3. Bold alternating Red / White 2 m racing kerbs (#FF4D5A / #FFFFFF)
      const kerbColor = alt ? PALETTE.kerbRed : PALETTE.kerbWhite;
      drawTrapezoid(a.screenX, yNear, a.kerbW, b.screenX, yFar, b.kerbW, kerbColor);

      // 4. Main sunlit coastal asphalt (bright daylight slate hazing to coastal horizon)
      const roadColor = mixHex(alt ? PALETTE.roadMain : PALETTE.roadAlt, PALETTE.roadHaze, hazeT);
      drawTrapezoid(a.screenX, yNear, a.roadW, b.screenX, yFar, b.roadW, roadColor);

      // 5. Crisp white track edge lines (#FFFFFF)
      const edgeWNear = Math.max(1.5, 0.24 * a.scaleX);
      const edgeWFar = Math.max(1, 0.24 * b.scaleX);
      drawSideQuad(a.screenX - a.roadW, a.screenX - a.roadW + edgeWNear, yNear, b.screenX - b.roadW, b.screenX - b.roadW + edgeWFar, yFar, PALETTE.roadEdge);
      drawSideQuad(a.screenX + a.roadW - edgeWNear, a.screenX + a.roadW, yNear, b.screenX + b.roadW - edgeWFar, b.screenX + b.roadW, yFar, PALETTE.roadEdge);

      // 6. Dashed white lane centerline
      if (alt) {
        drawTrapezoid(a.screenX, yNear, Math.max(1, 0.16 * a.scaleX), b.screenX, yFar, Math.max(0.8, 0.16 * b.scaleX), 'rgba(255, 255, 255, 0.72)');
      }

      // 7. Checkered Start / FINISH road strip at s = 0..8 m
      if (a.segIndex === 0 || a.segIndex === 1) {
        const checks = 10;
        for (let c = 0; c < checks; c++) {
          const u0 = -1 + (c / checks) * 2;
          const u1 = -1 + ((c + 1) / checks) * 2;
          const isWhite = (c + a.segIndex) % 2 === 0;
          drawSideQuad(
            a.screenX + u0 * a.roadW,
            a.screenX + u1 * a.roadW,
            yNear,
            b.screenX + u0 * b.roadW,
            b.screenX + u1 * b.roadW,
            yFar,
            isWhite ? '#FFFFFF' : PALETTE.ink,
          );
        }
      }

      // 8. Painted 2x4 starting grid slots just behind start line (s = 975..1014 m)
      if (a.s >= 976 && a.s <= 1012 && (a.segIndex % 2 === 0)) {
        for (const gx of [-2.8, 2.8]) {
          const gA = a.screenX + gx * a.scaleX;
          const gB = b.screenX + gx * b.scaleX;
          const hwA = 1.2 * a.scaleX;
          const hwB = 1.2 * b.scaleX;
          drawSideQuad(gA - hwA, gA + hwA, yNear, gB - hwB, gB + hwB, yFar, 'rgba(255, 255, 255, 0.55)');
        }
      }

      // 9. Animated Boost Pads on track & Cove Cutoff shortcut
      for (const pad of track.boostPads) {
        const ds = Math.abs(signedLoopDelta(track, a.s, pad.s));
        if (ds <= pad.length * 0.5) {
          const pxA = a.screenX + pad.x * a.scaleX;
          const pxB = b.screenX + pad.x * b.scaleX;
          const pwA = (pad.width * 0.5) * a.scaleX;
          const pwB = (pad.width * 0.5) * b.scaleX;
          const padCol = pad.isShortcut
            ? (alt ? '#FFD23F' : '#FF8A3D')
            : (alt ? '#35E0FF' : '#19C98C');
          drawSideQuad(pxA - pwA, pxA + pwA, yNear, pxB - pwB, pxB + pwB, yFar, padCol);
        }
      }

      maxYClip = Math.min(maxYClip, yFar);
    }

    // 10. Rubber drift skidmarks (#3F4A57) projected onto road surface
    ctx.fillStyle = PALETTE.skidMark;
    for (const sk of state.skidmarks) {
      const pt = projectWorldPoint(track, proj, sk.s, sk.x);
      if (!pt) continue;
      const r = Math.max(2, 0.28 * pt.scaleX);
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy, r * 1.4, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function projectWorldPoint(track, proj, worldS, worldX) {
    const dz = signedLoopDelta(track, proj.camS, worldS);
    if (dz < 2.6 || dz > 296) return null;
    const slices = proj.slices;
    // Locate bracketing slices by z
    let lo = 0;
    for (let i = 0; i < slices.length - 1; i++) {
      if (dz >= slices[i].z && dz <= slices[i + 1].z) {
        lo = i;
        break;
      }
    }
    const a = slices[lo];
    const b = slices[Math.min(slices.length - 1, lo + 1)];
    const span = Math.max(0.001, b.z - a.z);
    const t = Math.max(0, Math.min(1, (dz - a.z) / span));
    const baseX = lerp(a.screenX, b.screenX, t);
    const sy = lerp(a.screenY, b.screenY, t);
    const scaleX = lerp(a.scaleX, b.scaleX, t);
    const scaleY = lerp(a.scaleY, b.scaleY, t);
    const roadW = lerp(a.roadW, b.roadW, t);
    return {
      dz,
      sx: baseX + worldX * scaleX,
      baseX,
      sy,
      scaleX,
      scaleY,
      roadW,
    };
  }

  function drawPalmSprite(sx, sy, scale, propScale) {
    const h = 9.4 * scale * propScale;
    const trunkW = Math.max(4, 0.72 * scale * propScale);
    const outline = Math.max(2, Math.min(4, 0.055 * h));

    ctx.save();
    ctx.translate(sx, sy);

    // Elliptical ground shadow
    ctx.fillStyle = PALETTE.inkShadow;
    ctx.beginPath();
    ctx.ellipse(trunkW * 0.6, 0, trunkW * 2.8, trunkW * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gently curved sunlit trunk
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = trunkW + outline * 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(trunkW * 1.4, -h * 0.5, trunkW * 0.5, -h);
    ctx.stroke();

    ctx.strokeStyle = '#D99B52';
    ctx.lineWidth = trunkW;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(trunkW * 1.4, -h * 0.5, trunkW * 0.5, -h);
    ctx.stroke();

    // Lush toy-outlined palm crown (breaks the horizon!)
    ctx.translate(trunkW * 0.5, -h);
    const frondLen = h * 0.42;
    const angles = [-2.7, -2.05, -1.25, -0.45, 0.25, 0.95];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#42D95B' : '#65E86D';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = outline;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(frondLen * 0.55, -frondLen * 0.34, frondLen, frondLen * 0.14);
      ctx.quadraticCurveTo(frondLen * 0.48, frondLen * 0.08, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBillboardSprite(sx, sy, scale, label, accent) {
    const w = 7.8 * scale;
    const h = 3.0 * scale;
    const postH = 2.6 * scale;
    const outline = Math.max(2, Math.min(4, scale * 0.12));

    ctx.save();
    ctx.translate(sx, sy);

    // Twin steel legs
    ctx.fillStyle = '#E6EEF8';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    for (const px of [-w * 0.34, w * 0.26]) {
      ctx.fillRect(px, -postH, w * 0.08, postH);
      ctx.strokeRect(px, -postH, w * 0.08, postH);
    }

    // Main bright sign board
    drawRoundedRect(ctx, -w * 0.5, -postH - h, w, h, Math.max(4, h * 0.14));
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();

    // Colored header bar
    drawRoundedRect(ctx, -w * 0.46, -postH - h * 0.88, w * 0.92, h * 0.76, Math.max(3, h * 0.1));
    ctx.fillStyle = accent;
    ctx.fill();

    if (w > 46) {
      const fontSize = Math.max(9, Math.min(Math.round(h * 0.32), Math.round((w * 0.78) / Math.max(6, label.length) * 1.45)));
      ctx.fillStyle = accent === '#FFD23F' ? PALETTE.ink : '#FFFFFF';
      ctx.font = `900 ${fontSize}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -postH - h * 0.5);
    }
    ctx.restore();
  }

  function drawGrandstandSprite(sx, sy, scale, roofColor, label) {
    const w = 10.5 * scale;
    const h = 4.6 * scale;
    const outline = Math.max(2, Math.min(4, scale * 0.12));

    ctx.save();
    ctx.translate(sx, sy);
    drawRoundedRect(ctx, -w * 0.5, -h, w, h, Math.max(4, h * 0.1));
    ctx.fillStyle = '#F2F7FC';
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();

    // Colorful cheering crowd dots
    const dotColors = ['#EF3E4A', '#FFC21F', '#2F7DF6', '#19C98C', '#FF5FA2', '#FFFFFF'];
    const rows = 3;
    const cols = 10;
    const dotR = Math.max(1.8, w * 0.032);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = dotColors[(r * 3 + c) % dotColors.length];
        ctx.beginPath();
        ctx.arc(-w * 0.42 + (c / (cols - 1)) * w * 0.84, -h * 0.22 - r * h * 0.18, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bright awning roof
    drawRoundedRect(ctx, -w * 0.52, -h * 1.18, w * 1.04, h * 0.32, Math.max(4, h * 0.08));
    ctx.fillStyle = roofColor;
    ctx.fill();
    ctx.stroke();

    if (w > 64) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.max(10, Math.round(h * 0.2))}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -h * 1.02);
    }
    ctx.restore();
  }

  function drawFinishGantry(pt, state) {
    const spanHalf = pt.roadW * 1.30;
    const pillarW = Math.max(10, pt.scaleX * 0.98);
    const archH = Math.max(76, pt.scaleY * 9.6);
    const bannerH = Math.max(44, pt.scaleY * 3.4);
    const outline = Math.max(2.5, Math.min(5, pt.scaleX * 0.14));

    ctx.save();
    ctx.translate(pt.baseX, pt.sy);

    // Left & right striped support towers
    for (const side of [-1, 1]) {
      const px = side < 0 ? -spanHalf - pillarW * 0.6 : spanHalf - pillarW * 0.4;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = outline;
      ctx.fillRect(px, -archH, pillarW, archH);
      ctx.strokeRect(px, -archH, pillarW, archH);
      // Red stripes
      ctx.fillStyle = PALETTE.kerbRed;
      for (let k = 0; k < 4; k += 2) {
        ctx.fillRect(px + 1, -archH + (k / 4) * archH, pillarW - 2, archH * 0.22);
      }
    }

    // Overhead monumental checkered FINISH banner
    const bx = -spanHalf - pillarW * 0.6;
    const bw = (spanHalf + pillarW * 0.6) * 2;
    const by = -archH - bannerH * 0.35;
    drawRoundedRect(ctx, bx, by, bw, bannerH, Math.max(6, bannerH * 0.15));
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = outline;
    ctx.stroke();

    // Checkered top & bottom trim strips
    const ch = Math.max(4, bannerH * 0.18);
    const cols = 16;
    const cw = bw / cols;
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#FFFFFF' : PALETTE.kerbRed;
      ctx.fillRect(bx + c * cw, by + 2, cw, ch);
      ctx.fillStyle = c % 2 === 1 ? '#FFFFFF' : PALETTE.ink;
      ctx.fillRect(bx + c * cw, by + bannerH - ch - 2, cw, ch);
    }

    // Bold banner text fitted cleanly inside gantry width
    const player = state.karts.find((k) => k.isPlayer);
    const bannerLabel = player && (player.lap === TOTAL_LAPS || state.phase === 'finished')
      ? 'FINISH'
      : 'CORAL BAY';
    const fontSize = Math.max(14, Math.min(68, Math.round(bannerH * 0.54), Math.round((bw * 0.78) / Math.max(5, bannerLabel.length) * 1.4)));
    ctx.font = `900 ${fontSize}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawOutlinedText(ctx, bannerLabel, 0, by + bannerH * 0.52, PALETTE.hudYellow, Math.max(2, outline * 1.1));

    // Glowing Red/Amber/Green gantry lights hanging below arch
    const lightR = Math.max(3.5, bannerH * 0.15);
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * lightR * 3.1;
      const ly = by + bannerH + lightR * 1.4;
      const col = state.phase === 'countdown'
        ? (i === 0 ? '#FF4D5A' : i === 1 ? '#FFD23F' : '#4A5670')
        : '#19C98C';
      ctx.fillStyle = col;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = Math.max(1.5, outline * 0.7);
      ctx.beginPath();
      ctx.arc(lx, ly, lightR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawItemBoxSprite(sx, sy, scale, elapsed, phase) {
    const size = Math.max(10, 1.65 * scale * 1.55);
    const half = size * 0.5;
    const bob = Math.sin(elapsed * 4.5 + phase) * size * 0.14;
    const outline = Math.max(2, Math.min(4, size * 0.065));

    ctx.save();
    ctx.translate(sx, sy);

    // Elliptical ground shadow
    ctx.fillStyle = PALETTE.inkShadow;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.9, half * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -half * 1.25 + bob);

    // White glow halo behind rainbow cube
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.arc(0, 0, half * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // 4-face vibrant rainbow prism cube (#FF5A5A, #FFD23F, #3DDC84, #3AA0FF)
    drawRoundedRect(ctx, -half, -half, size, size, Math.max(3, size * 0.16));
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#FF5A5A';
    ctx.fillRect(-half, -half, half, half);
    ctx.fillStyle = '#FFD23F';
    ctx.fillRect(0, -half, half, half);
    ctx.fillStyle = '#3DDC84';
    ctx.fillRect(-half, 0, half, half);
    ctx.fillStyle = '#3AA0FF';
    ctx.fillRect(0, 0, half, half);
    // Specular white highlight band
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(-half, -half, size, size * 0.22);
    ctx.restore();

    drawRoundedRect(ctx, -half, -half, size, size, Math.max(3, size * 0.16));
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();

    // Bold upright '?' readable at thumbnail size
    ctx.font = `900 ${Math.max(10, Math.round(size * 0.68))}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawOutlinedText(ctx, '?', 0, 1, '#FFFFFF', Math.max(2, outline * 1.05));
    ctx.restore();
  }

  function drawOilSlickSprite(sx, sy, scale) {
    const rx = Math.max(11, 1.22 * scale * 1.28);
    const ry = rx * 0.38;
    const outline = Math.max(2.5, Math.min(4, rx * 0.085));
    ctx.save();
    ctx.translate(sx, sy);

    // Subtle ground contact shadow
    ctx.fillStyle = PALETTE.inkShadow;
    ctx.beginPath();
    ctx.ellipse(2, 3, rx * 1.04, ry * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // Organic wavy/lobular toy-plastic oil puddle silhouette
    ctx.beginPath();
    ctx.moveTo(-rx * 0.92, -ry * 0.12);
    ctx.bezierCurveTo(-rx * 1.06, -ry * 0.78, -rx * 0.38, -ry * 1.12, rx * 0.08, -ry * 0.88);
    ctx.bezierCurveTo(rx * 0.52, -ry * 1.15, rx * 1.08, -ry * 0.62, rx * 0.96, 0.04 * ry);
    ctx.bezierCurveTo(rx * 1.04, ry * 0.78, rx * 0.44, ry * 1.12, -rx * 0.04, ry * 0.88);
    ctx.bezierCurveTo(-rx * 0.54, ry * 1.14, -rx * 1.04, ry * 0.62, -rx * 0.92, -ry * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#6D28D9';
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner bright violet oil sheen pool
    ctx.fillStyle = '#8B5CF6';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.08, -ry * 0.06, rx * 0.58, ry * 0.48, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Crisp lavender-white glossy highlight arc
    ctx.strokeStyle = '#F5F3FF';
    ctx.lineWidth = Math.max(2, outline * 0.8);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-rx * 0.14, ry * 0.06, rx * 0.44, Math.PI * 1.14, Math.PI * 1.62);
    ctx.stroke();

    // Small secondary specular dot
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(rx * 0.36, -ry * 0.24, rx * 0.10, ry * 0.12, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // 3 tiny ink-outlined splash droplets scattered cleanly around puddle
    const drops = [
      { dx: -rx * 1.24, dy: -ry * 0.28, r: rx * 0.12 },
      { dx: rx * 1.22, dy: ry * 0.36, r: rx * 0.095 },
      { dx: rx * 0.62, dy: -ry * 1.22, r: rx * 0.085 },
    ];
    for (const d of drops) {
      ctx.fillStyle = '#7C3AED';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = Math.max(2, outline * 0.72);
      ctx.beginPath();
      ctx.ellipse(d.dx, d.dy, d.r, d.r * 0.56, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMissileSprite(sx, sy, scale, pulse) {
    const r = Math.max(8, 0.9 * scale * 1.45);
    const outline = Math.max(2, Math.min(4, r * 0.16));
    ctx.save();
    ctx.translate(sx, sy - r * 1.1);
    // Exhaust flare
    ctx.fillStyle = PALETTE.flameInner;
    ctx.beginPath();
    ctx.arc(0, r * 0.35, r * (0.65 + Math.sin(pulse) * 0.15), 0, Math.PI * 2);
    ctx.fill();
    // Red finned missile body (#FF3355)
    ctx.fillStyle = '#FF3355';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.85, r * 0.65);
    ctx.lineTo(0, r * 0.25);
    ctx.lineTo(-r * 0.85, r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Toy-plastic vector kart drawn from chase rear-3/4 view (used for both Rivals and huge Hero Kart!)
  function drawToyKartRear(sx, sy, kartW, kart, isHero, elapsed, isLockedTarget) {
    const kartH = kartW * 0.66;
    const outline = isHero ? 6 : Math.max(2, Math.min(4, kartW * 0.036));
    const leanRad = isHero
      ? (kart.driftAngleDeg * Math.PI) / 180 * 0.36 + kart.steerVisual * 0.08
      : kart.steerVisual * 0.08;
    const hopPx = kart.hopHeight * (kartW * 0.28);

    ctx.save();
    ctx.translate(sx, sy);

    // Elliptical ground contact shadow
    ctx.fillStyle = PALETTE.inkShadow;
    ctx.beginPath();
    ctx.ellipse(0, kartH * 0.02, kartW * 0.54, kartH * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Post-hit invulnerability shimmer
    if (kart.invulnTimer > 0 && kart.spinTimer <= 0 && Math.floor(elapsed * 16) % 2 === 0) {
      ctx.globalAlpha = 0.68;
    }

    ctx.translate(0, -hopPx);
    if (kart.spinTimer > 0) {
      ctx.rotate(Math.sin(kart.spinAngle) * 0.35);
      ctx.scale(Math.cos(kart.spinAngle) * 0.85 || 0.25, 1);
    } else {
      ctx.rotate(leanRad);
    }

    // 1. Rear wide racing slicks (left & right)
    const wheelW = kartW * 0.20;
    const wheelH = kartH * 0.42;
    for (const side of [-1, 1]) {
      const wx = side * kartW * 0.38 - wheelW * 0.5;
      const wy = -wheelH;
      drawRoundedRect(ctx, wx, wy, wheelW, wheelH, wheelW * 0.28);
      ctx.fillStyle = '#2B344D';
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = outline;
      ctx.stroke();
      // Tire tread highlight
      ctx.fillStyle = '#4B597A';
      ctx.fillRect(wx + wheelW * 0.22, wy + wheelH * 0.16, wheelW * 0.56, wheelH * 0.16);
    }

    // 2. Lower rear bumper & wide toy-plastic sidepods (2-tone shading + white rim highlight)
    drawRoundedRect(ctx, -kartW * 0.40, -kartH * 0.54, kartW * 0.80, kartH * 0.44, kartH * 0.16);
    ctx.fillStyle = kart.shade;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();

    // Main bright glossy upper cowl
    ctx.beginPath();
    ctx.moveTo(-kartW * 0.36, -kartH * 0.24);
    ctx.quadraticCurveTo(-kartW * 0.34, -kartH * 0.64, -kartW * 0.16, -kartH * 0.68);
    ctx.lineTo(kartW * 0.16, -kartH * 0.68);
    ctx.quadraticCurveTo(kartW * 0.34, -kartH * 0.64, kartW * 0.36, -kartH * 0.24);
    ctx.closePath();
    ctx.fillStyle = kart.body;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();

    // White sunlit top rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = Math.max(2, outline * 0.65);
    ctx.beginPath();
    ctx.moveTo(-kartW * 0.24, -kartH * 0.59);
    ctx.lineTo(kartW * 0.24, -kartH * 0.59);
    ctx.stroke();

    // 3. Elevated rear aero spoiler wing
    const wingY = -kartH * 0.72;
    drawRoundedRect(ctx, -kartW * 0.38, wingY, kartW * 0.76, kartH * 0.14, kartH * 0.05);
    ctx.fillStyle = kart.body;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.stroke();
    ctx.fillStyle = kart.stripe;
    ctx.fillRect(-kartW * 0.18, wingY + kartH * 0.03, kartW * 0.36, kartH * 0.07);

    // 4. Driver shoulders + glossy spherical helmet with original stripe
    const helmR = kartW * 0.165;
    const helmY = -kartH * 0.84;
    ctx.fillStyle = kart.helmet;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = outline;
    ctx.beginPath();
    ctx.arc(0, helmY, helmR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Helmet racing stripe & sunlit shine dot
    ctx.fillStyle = kart.body;
    ctx.fillRect(-helmR * 0.24, helmY - helmR * 0.92, helmR * 0.48, helmR * 1.84);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(-helmR * 0.38, helmY - helmR * 0.34, helmR * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // 5. Twin chrome exhaust pipes
    const pipeR = kartW * 0.052;
    for (const side of [-1, 1]) {
      const ex = side * kartW * 0.18;
      const ey = -kartH * 0.26;
      ctx.fillStyle = '#C9D6E8';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = Math.max(2, outline * 0.7);
      ctx.beginPath();
      ctx.arc(ex, ey, pipeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(ex, ey, pipeR * 0.52, 0, Math.PI * 2);
      ctx.fill();

      // Blazing Nitro Exhaust Flames (#FFB020 -> #FF5A2A) when boosting,
      // or cel-shaded white exhaust puffs on close racing karts for crisp motion!
      if (kart.boostTimer > 0) {
        const fl = kartH * (0.28 + Math.sin(elapsed * 52 + side) * 0.07);
        ctx.fillStyle = PALETTE.flameOuter;
        ctx.beginPath();
        ctx.moveTo(ex - pipeR * 1.25, ey);
        ctx.lineTo(ex, ey + fl);
        ctx.lineTo(ex + pipeR * 1.25, ey);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.flameInner;
        ctx.beginPath();
        ctx.moveTo(ex - pipeR * 0.7, ey);
        ctx.lineTo(ex, ey + fl * 0.65);
        ctx.lineTo(ex + pipeR * 0.7, ey);
        ctx.closePath();
        ctx.fill();
      } else if (kart.speedKmh >= 85 && kartW >= 105) {
        const phase = (elapsed * 7 + kart.number * 0.7 + (side > 0 ? 0.5 : 0)) % 1;
        const p1R = pipeR * (0.72 + phase * 0.26);
        const p2R = pipeR * (0.50 + ((phase + 0.5) % 1) * 0.22);
        const puffOutline = Math.max(1.8, outline * 0.45);
        const puffs = [
          { px: ex + side * pipeR * 0.45, py: ey + pipeR * (1.25 + phase * 0.6), r: p1R },
          { px: ex + side * pipeR * 1.05, py: ey + pipeR * (2.15 + ((phase + 0.5) % 1) * 0.5), r: p2R },
        ];
        for (const pf of puffs) {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = puffOutline;
          ctx.beginPath();
          ctx.arc(pf.px, pf.py, pf.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#D6EEFF';
          ctx.beginPath();
          ctx.arc(pf.px + pf.r * 0.16, pf.py + pf.r * 0.2, pf.r * 0.48, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 6. Crisp Racing Number Roundel (1-8) on rear tail
    const badgeR = kartW * 0.105;
    const badgeY = -kartH * 0.40;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = Math.max(1.8, outline * 0.65);
    ctx.beginPath();
    ctx.arc(0, badgeY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (kartW > 42) {
      ctx.fillStyle = PALETTE.ink;
      ctx.font = `900 ${Math.max(10, Math.round(badgeR * 1.35))}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(kart.number), 0, badgeY + 1);
    }

    // 7. Blazing Drift Sparks off rear wheels (Level 1 #3AD8FF, Level 2 #FFB020 + cyan)
    if (kart.drifting) {
      const sparkColor = kart.driftLevel >= 2 ? PALETTE.sparkL2 : PALETTE.sparkL1;
      const altSpark = kart.driftLevel >= 2 ? PALETTE.sparkL1 : '#FFFFFF';
      for (const side of [-1, 1]) {
        const wx = side * kartW * 0.41;
        const wy = -kartH * 0.06;
        ctx.fillStyle = sparkColor;
        ctx.beginPath();
        ctx.arc(wx, wy, kartW * (kart.driftLevel >= 2 ? 0.075 : 0.055), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(wx, wy, kartW * 0.036, 0, Math.PI * 2);
        ctx.fill();

        const rays = kart.driftLevel >= 2 ? 7 : 5;
        ctx.lineCap = 'round';
        for (let r = 0; r < rays; r++) {
          const ang = Math.PI * 0.25 + (r - (rays - 1) * 0.5) * 0.24 + (side < 0 ? 0.45 : -0.45);
          const len = kartW * (0.18 + ((r * 17 + Math.floor(elapsed * 30)) % 10) * 0.014);
          ctx.strokeStyle = r % 2 === 0 ? sparkColor : altSpark;
          ctx.lineWidth = isHero ? 5 : 2.5;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + Math.cos(ang) * len * side, wy + Math.abs(Math.sin(ang)) * len * 0.55);
          ctx.stroke();
        }
      }
    }

    ctx.restore();

    // 8. Spin-out dizzy star ring overhead when hit
    if (kart.spinTimer > 0) {
      ctx.save();
      ctx.translate(sx, sy - kartH * 1.18);
      ctx.strokeStyle = PALETTE.hudYellow;
      ctx.lineWidth = Math.max(2, outline * 0.7);
      ctx.beginPath();
      ctx.ellipse(0, 0, kartW * 0.34, kartH * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = elapsed * 8 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = i % 2 === 0 ? PALETTE.hudYellow : PALETTE.hudCyan;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * kartW * 0.34, Math.sin(a) * kartH * 0.14, Math.max(3, kartW * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Bold Red Missile LOCK-ON Reticle around yellow leader when holding MISSILE!
    if (isLockedTarget) {
      const box = Math.max(66, kartW * 1.18);
      const half = box * 0.5;
      const cy = sy - kartH * 0.55;
      const arm = box * 0.26;
      ctx.save();
      ctx.translate(sx, cy);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 8;
      drawLockCorners(ctx, half, arm);
      ctx.strokeStyle = '#FF3355';
      ctx.lineWidth = 4.5;
      drawLockCorners(ctx, half, arm);

      // Crisp "LOCK" tag docked cleanly to the right of the reticle (zero overlap with FINISH gantry!)
      const tagX = half + 12;
      const tagY = -13;
      const tagW = 74;
      const tagH = 26;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(half + 1, 0);
      ctx.lineTo(tagX + 1, 0);
      ctx.stroke();
      ctx.strokeStyle = '#FF3355';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(half + 1, 0);
      ctx.lineTo(tagX + 1, 0);
      ctx.stroke();

      drawRoundedRect(ctx, tagX, tagY, tagW, tagH, 8);
      ctx.fillStyle = '#FF3355';
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 17px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LOCK', tagX + tagW * 0.5, tagY + tagH * 0.5 + 0.5);
      ctx.restore();
    }
  }

  function drawLockCorners(ctx2d, h, arm) {
    ctx2d.beginPath();
    ctx2d.moveTo(-h, -h + arm); ctx2d.lineTo(-h, -h); ctx2d.lineTo(-h + arm, -h);
    ctx2d.moveTo(h - arm, -h); ctx2d.lineTo(h, -h); ctx2d.lineTo(h, -h + arm);
    ctx2d.moveTo(h, h - arm); ctx2d.lineTo(h, h); ctx2d.lineTo(h - arm, h);
    ctx2d.moveTo(-h + arm, h); ctx2d.lineTo(-h, h); ctx2d.lineTo(-h, h - arm);
    ctx2d.stroke();
  }

  function drawDepthSortedEntities(track, proj, state, m) {
    const drawables = [];
    const player = state.karts.find((k) => k.isPlayer);

    // 1. Trackside props from visible slices (deduplicated per track segment index, skip ultra-close props blocking hero)
    const seenPropsSeg = new Set();
    for (let i = 1; i < proj.slices.length - 1; i++) {
      const sl = proj.slices[i];
      if (sl.z < 12.5 || !sl.seg.props || seenPropsSeg.has(sl.segIndex)) continue;
      seenPropsSeg.add(sl.segIndex);
      for (const prop of sl.seg.props) {
        const sx = sl.screenX + prop.side * prop.offset * sl.scaleX;
        drawables.push({
          dz: sl.z,
          draw: () => {
            if (prop.kind === 'palm') drawPalmSprite(sx, sl.screenY, sl.scaleY, prop.scale);
            else if (prop.kind === 'billboard') drawBillboardSprite(sx, sl.screenY, sl.scaleX, prop.label, prop.color);
            else if (prop.kind === 'grandstand') drawGrandstandSprite(sx, sl.screenY, sl.scaleX, prop.roof, prop.label);
            else if (prop.kind === 'pier_post') {
              const pw = Math.max(4, 0.55 * sl.scaleX);
              const ph = Math.max(10, 1.9 * sl.scaleY);
              ctx.fillStyle = PALETTE.boardwalkDark;
              ctx.strokeStyle = PALETTE.ink;
              ctx.lineWidth = Math.max(1.5, pw * 0.2);
              ctx.fillRect(sx - pw * 0.5, sl.screenY - ph, pw, ph);
              ctx.strokeRect(sx - pw * 0.5, sl.screenY - ph, pw, ph);
            } else if (prop.kind === 'cliff_flag') {
              const fh = Math.max(16, 4.2 * sl.scaleY);
              ctx.strokeStyle = PALETTE.ink;
              ctx.lineWidth = Math.max(2, sl.scaleX * 0.14);
              ctx.beginPath();
              ctx.moveTo(sx, sl.screenY);
              ctx.lineTo(sx, sl.screenY - fh);
              ctx.stroke();
              ctx.fillStyle = prop.color;
              ctx.beginPath();
              ctx.moveTo(sx, sl.screenY - fh);
              ctx.lineTo(sx + fh * 0.48, sl.screenY - fh * 0.85);
              ctx.lineTo(sx, sl.screenY - fh * 0.68);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else if (prop.kind === 'umbrella') {
              const r = Math.max(8, 2.2 * sl.scaleX);
              ctx.strokeStyle = PALETTE.ink;
              ctx.lineWidth = Math.max(2, r * 0.12);
              ctx.beginPath();
              ctx.moveTo(sx, sl.screenY);
              ctx.lineTo(sx, sl.screenY - r * 1.15);
              ctx.stroke();
              ctx.fillStyle = prop.color;
              ctx.beginPath();
              ctx.arc(sx, sl.screenY - r * 1.1, r, Math.PI, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else if (prop.kind === 'lighthouse') {
              const lh = 13 * sl.scaleY * prop.scale;
              const lw = 3.2 * sl.scaleX * prop.scale;
              ctx.fillStyle = '#FFFFFF';
              ctx.strokeStyle = PALETTE.ink;
              ctx.lineWidth = Math.max(2, lw * 0.08);
              ctx.beginPath();
              ctx.moveTo(sx - lw * 0.5, sl.screenY);
              ctx.lineTo(sx - lw * 0.32, sl.screenY - lh);
              ctx.lineTo(sx + lw * 0.32, sl.screenY - lh);
              ctx.lineTo(sx + lw * 0.5, sl.screenY);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = PALETTE.kerbRed;
              ctx.fillRect(sx - lw * 0.36, sl.screenY - lh * 0.72, lw * 0.72, lh * 0.2);
              ctx.fillStyle = PALETTE.hudYellow;
              ctx.beginPath();
              ctx.arc(sx, sl.screenY - lh * 1.04, lw * 0.34, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          },
        });
      }
    }

    // 2. Monumental Start / FINISH Gantry at s = 0
    const gantryPt = projectWorldPoint(track, proj, 0, 0);
    if (gantryPt) {
      drawables.push({
        dz: gantryPt.dz,
        draw: () => drawFinishGantry(gantryPt, state),
      });
    }

    // 3. Rainbow Item Boxes (rows of 5 at s = 140, 310, 560, 820)
    for (const box of track.itemBoxes) {
      if (box.respawnTimer > 0) continue;
      const pt = projectWorldPoint(track, proj, box.s, box.x);
      if (!pt) continue;
      drawables.push({
        dz: pt.dz,
        draw: () => drawItemBoxSprite(pt.sx, pt.sy, pt.scaleX, state.elapsed, box.phase),
      });
    }

    // 4. Purple Oil Slicks
    for (const oil of state.hazards) {
      const pt = projectWorldPoint(track, proj, oil.s, oil.x);
      if (!pt) continue;
      drawables.push({
        dz: pt.dz,
        draw: () => drawOilSlickSprite(pt.sx, pt.sy, pt.scaleX),
      });
    }

    // 5. Flying Red Finned Missiles
    for (const missile of state.projectiles) {
      const pt = projectWorldPoint(track, proj, missile.s, missile.x);
      if (!pt) continue;
      drawables.push({
        dz: pt.dz,
        draw: () => drawMissileSprite(pt.sx, pt.sy, pt.scaleX, missile.pulse),
      });
    }

    // 6. All 7 Rival Karts (projected accurately in 3D!)
    for (const rival of state.karts) {
      if (rival.isPlayer) continue;
      const pt = projectWorldPoint(track, proj, rival.s, rival.x);
      if (!pt) continue;
      const kartW = Math.max(18, Math.min(265, 2.35 * pt.scaleX * 1.85));
      const isLocked = Boolean(player && player.lockTargetId === rival.id);
      drawables.push({
        dz: pt.dz,
        draw: () => drawToyKartRear(pt.sx, pt.sy, kartW, rival, false, state.elapsed, isLocked),
      });
    }

    // Sort far-to-near and paint cleanly!
    drawables.sort((a, b) => b.dz - a.dz);
    for (const item of drawables) {
      item.draw();
    }

    // 7. Foreground Hero Kart (#5 Red, ~280x185 px = ~22% frame width, 6 px #141B34 outline!)
    if (player) {
      const heroW = 276 * m.scaleX;
      const lateralShift = (player.x - proj.camX) * 24 * m.scaleX;
      const heroX = m.W * 0.5 + lateralShift;
      const heroY = m.H - 42 * m.scaleY;
      drawToyKartRear(heroX, heroY, heroW, player, true, state.elapsed, false);
    }
  }

  function drawItemIcon(itemId, radius) {
    if (itemId === 'NITRO') {
      // Blue lightning canister (#22D3FF)
      drawRoundedRect(ctx, -radius * 0.52, -radius * 0.72, radius * 1.04, radius * 1.44, radius * 0.25);
      ctx.fillStyle = '#22D3FF';
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.stroke();
      // Gold lightning bolt
      ctx.fillStyle = PALETTE.hudYellow;
      ctx.beginPath();
      ctx.moveTo(radius * 0.14, -radius * 0.52);
      ctx.lineTo(-radius * 0.28, radius * 0.04);
      ctx.lineTo(radius * 0.02, radius * 0.04);
      ctx.lineTo(-radius * 0.14, radius * 0.54);
      ctx.lineTo(radius * 0.28, -radius * 0.04);
      ctx.lineTo(-radius * 0.02, -radius * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (itemId === 'MISSILE') {
      // Red finned homing missile (#FF3355)
      ctx.fillStyle = '#FF3355';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.85);
      ctx.quadraticCurveTo(radius * 0.42, -radius * 0.35, radius * 0.38, radius * 0.45);
      ctx.lineTo(radius * 0.76, radius * 0.78);
      ctx.lineTo(radius * 0.24, radius * 0.62);
      ctx.lineTo(-radius * 0.24, radius * 0.62);
      ctx.lineTo(-radius * 0.76, radius * 0.78);
      ctx.lineTo(-radius * 0.38, radius * 0.45);
      ctx.quadraticCurveTo(-radius * 0.42, -radius * 0.35, 0, -radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -radius * 0.12, radius * 0.20, 0, Math.PI * 2);
      ctx.fill();
    } else if (itemId === 'OIL') {
      // Purple glossy oil puddle (#6D28D9)
      ctx.fillStyle = '#6D28D9';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.12, radius * 0.82, radius * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D8B4FE';
      ctx.beginPath();
      ctx.ellipse(-radius * 0.24, 0, radius * 0.26, radius * 0.14, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMinimap(track, karts, x, y, size) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, 16);
    ctx.fillStyle = 'rgba(242, 251, 255, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    const { minX, maxX, minY, maxY } = track.mapBounds;
    const pad = 18;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const sc = Math.min((size - pad * 2) / spanX, (size - pad * 2) / spanY);
    const ox = x + (size - spanX * sc) * 0.5 - minX * sc;
    const oy = y + (size - spanY * sc) * 0.5 - minY * sc;

    // Track loop outline
    ctx.beginPath();
    track.segments.forEach((seg, idx) => {
      const px = ox + seg.mapX * sc;
      const py = oy + seg.mapY * sc;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#8FA1B8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Start/Finish marker
    const s0 = track.segments[0];
    ctx.fillStyle = '#FF4D5A';
    ctx.fillRect(ox + s0.mapX * sc - 4, oy + s0.mapY * sc - 4, 8, 8);

    // Project all 8 karts using real track position + lateral offset, then apply gentle
    // display-only separation so every rival dot is distinctly visible (hero drawn last on top)
    const minSep = 8.2;
    const minXBound = x + 10;
    const maxXBound = x + size - 10;
    const minYBound = y + 10;
    const maxYBound = y + size - 10;
    const dotNodes = karts.map((k) => {
      const seg = sampleTrackAtS(track, k.s);
      const latPx = Math.max(-5.5, Math.min(5.5, k.x * 1.15));
      const bx = ox + seg.mapX * sc + seg.nx * latPx;
      const by = oy + seg.mapY * sc + seg.ny * latPx;
      return { kart: k, bx, by, px: bx, py: by };
    });

    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < dotNodes.length; i++) {
        for (let j = i + 1; j < dotNodes.length; j++) {
          const a = dotNodes[i];
          const b = dotNodes[j];
          let dx = b.px - a.px;
          let dy = b.py - a.py;
          let dist = Math.hypot(dx, dy);
          if (dist < minSep) {
            if (dist < 0.01) {
              const ang = ((i * 1.7 + j * 2.3) % (Math.PI * 2));
              dx = Math.cos(ang);
              dy = Math.sin(ang);
              dist = 1;
            }
            const push = (minSep - dist) * 0.52;
            const ux = dx / dist;
            const uy = dy / dist;
            if (!a.kart.isPlayer) { a.px -= ux * push; a.py -= uy * push; }
            if (!b.kart.isPlayer) { b.px += ux * push; b.py += uy * push; }
          }
        }
      }
      for (const n of dotNodes) {
        const offX = Math.max(-9, Math.min(9, n.px - n.bx));
        const offY = Math.max(-9, Math.min(9, n.py - n.by));
        n.px = Math.max(minXBound, Math.min(maxXBound, n.bx + offX));
        n.py = Math.max(minYBound, Math.min(maxYBound, n.by + offY));
      }
    }

    // Draw all 7 rival dots cleanly with crisp #141B34 ink rings
    for (const n of dotNodes) {
      if (n.kart.isPlayer) continue;
      ctx.fillStyle = n.kart.body;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(n.px, n.py, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Draw larger white-ringed hero dot last on top
    const heroNode = dotNodes.find((n) => n.kart.isPlayer);
    if (heroNode) {
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(heroNode.px, heroNode.py, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = heroNode.kart.body;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(heroNode.px, heroNode.py, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5 Locked Thumbnail-Legible HUD Clusters (60-72px main digits, >=24-26px labels, #141B34 panels)
  function drawHudClusters(game, m, isMuted) {
    const { state, track } = game;
    const tel = game.getTelemetry();
    const { W, H } = m;

    // ── CLUSTER 1 (Top-Left): LAP 1/3 (60px) + Lap Splits & BEST ──
    ctx.save();
    drawRoundedRect(ctx, 18, 16, 258, 178, 18);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 26px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, 'LAP', 34, 62, PALETTE.hudYellow, 3.5);
    ctx.font = '900 60px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, `${tel.lap}/${tel.totalLaps}`, 98, 72, '#FFFFFF', 4.5);

    ctx.font = '800 21px "Segoe UI", monospace';
    ctx.fillStyle = '#D6EEFF';
    ctx.fillText(`L1  ${tel.lap1}`, 34, 106);
    ctx.fillText(`L2  ${tel.lap2}`, 34, 130);
    ctx.fillText(`L3  ${tel.lap3}`, 34, 154);
    ctx.fillStyle = PALETTE.hudYellow;
    ctx.fillText(`BST ${tel.bestLap}`, 34, 180);
    ctx.restore();

    // ── CLUSTER 2 (Top-Center): RACE TIME (60px) ──
    ctx.save();
    const tw = 312;
    drawRoundedRect(ctx, W * 0.5 - tw * 0.5, 16, tw, 84, 18);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 58px "Segoe UI", monospace';
    drawOutlinedText(ctx, tel.raceTime, W * 0.5, 60, '#FFFFFF', 4.5);
    ctx.restore();

    // ── CLUSTER 3 (Top-Right): POS 5/8 (72px) + 150x150 Minimap ──
    ctx.save();
    const pw = 236;
    const px = W - pw - 18;
    drawRoundedRect(ctx, px, 16, pw, 92, 18);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 26px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, 'POS', px + 18, 66, PALETTE.hudYellow, 3.5);
    ctx.font = '900 72px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, `${tel.pos}/${tel.totalKarts}`, px + 84, 86, PALETTE.hudYellow, 4.5);

    // Minimap neatly beneath POS
    drawMinimap(track, state.karts, W - 168, 120, 150);

    // Compact SFX toggle button left of minimap
    const muteBtn = { id: 'mute', x: W - 224, y: 120, w: 46, h: 40 };
    state.activeButtons.push(muteBtn);
    drawRoundedRect(ctx, muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h, 10);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isMuted ? '#FF4D5A' : PALETTE.hudCyan;
    ctx.font = '900 14px "Segoe UI", sans-serif';
    ctx.fillText(isMuted ? 'OFF' : 'SFX', muteBtn.x + 23, muteBtn.y + 20);
    ctx.restore();

    // ── CLUSTER 4 (Bottom-Left): SPEED (72px) + BOOST BAR ──
    ctx.save();
    const sw = 286;
    const sh = 128;
    const sx = 18;
    const sy = H - sh - 18;
    drawRoundedRect(ctx, sx, sy, sw, sh, 18);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = tel.boostPct > 0 ? PALETTE.hudYellow : '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 72px "Segoe UI", monospace';
    drawOutlinedText(ctx, String(tel.speedKmh).padStart(3, '0'), sx + 18, sy + 76, tel.boostPct > 0 ? PALETTE.hudYellow : PALETTE.hudCyan, 4.5);
    ctx.font = '900 26px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, 'km/h', sx + 182, sy + 74, '#FFFFFF', 3.5);

    // Boost bar + percentage label underneath
    const barX = sx + 18;
    const barY = sy + 92;
    const barW = sw - 36;
    const barH = 22;
    drawRoundedRect(ctx, barX, barY, barW, barH, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
    if (tel.boostPct > 0) {
      drawRoundedRect(ctx, barX, barY, Math.max(14, (barW * tel.boostPct) / 100), barH, 8);
      ctx.fillStyle = tel.boostPct >= 50 ? PALETTE.flameInner : PALETTE.hudCyan;
      ctx.fill();
    }
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawOutlinedText(ctx, `BOOST ${tel.boostPct}%`, barX + barW * 0.5, barY + barH * 0.5 + 1, '#FFFFFF', 3);
    ctx.restore();

    // ── CLUSTER 5 (Bottom-Right): ITEM CARD (128x128) + ITEMS USED (26px) ──
    ctx.save();
    const cardW = 152;
    const cardH = 126;
    const ix = W - cardW - 18;
    const iy = H - cardH - 54;
    drawRoundedRect(ctx, ix, iy, cardW, cardH, 18);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = tel.heldItem ? ITEM_TYPES[tel.heldItem.id].glow : '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();

    if (tel.heldItem) {
      ctx.save();
      ctx.translate(ix + cardW * 0.5, iy + 48);
      drawItemIcon(tel.heldItem.id, 34);
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 24px "Segoe UI", sans-serif';
      drawOutlinedText(ctx, `${tel.heldItem.id} ×${tel.heldItem.count}`, ix + cardW * 0.5, iy + 104, ITEM_TYPES[tel.heldItem.id].glow, 3.5);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = '900 24px "Segoe UI", sans-serif';
      ctx.fillText('ITEM', ix + cardW * 0.5, iy + 54);
      ctx.font = '800 18px "Segoe UI", sans-serif';
      ctx.fillText('[E / CTRL]', ix + cardW * 0.5, iy + 88);
    }

    // ITEMS USED pill directly below item card (26px)
    drawRoundedRect(ctx, ix, iy + cardH + 6, cardW, 34, 10);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, `USED  ${tel.itemsUsed}`, ix + cardW * 0.5, iy + cardH + 24, '#FFFFFF', 3);
    ctx.restore();

    // Countdown lights / Action banner
    if (state.phase === 'countdown') {
      const step = Math.ceil(state.countdownTimer / 0.8);
      const text = step > 0 ? String(step) : 'GO!';
      const col = step >= 3 ? '#FF4D5A' : step === 2 ? '#FFD23F' : '#19C98C';
      ctx.save();
      ctx.font = '900 96px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawOutlinedText(ctx, text, W * 0.5, H * 0.34, col, 8);
      ctx.restore();
    } else if (state.bannerTimer > 0 && state.bannerText && state.phase === 'racing') {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 44px "Segoe UI", sans-serif';
      drawOutlinedText(ctx, state.bannerText, W * 0.5, 134, state.bannerColor, 6);
      ctx.restore();
    }
  }

  function drawTitleOverlay(game, m) {
    const { W, H } = m;
    ctx.save();
    const cw = 520;
    const ch = 200;
    const cx = W * 0.5 - cw * 0.5;
    const cy = H * 0.34;
    drawRoundedRect(ctx, cx, cy, cw, ch, 24);
    ctx.fillStyle = PALETTE.inkPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudYellow;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px "Segoe UI", sans-serif';
    drawOutlinedText(ctx, GAME_TITLE_UPPER, W * 0.5, cy + 52, PALETTE.hudYellow, 5);

    ctx.fillStyle = '#CFF3FF';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('8 KARTS  •  3 LAPS  •  DRIFT BOOST  •  PRESS ENTER', W * 0.5, cy + 96);

    const btn = { id: 'start', x: W * 0.5 - 125, y: cy + 124, w: 250, h: 52 };
    game.state.activeButtons.push(btn);
    drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = '#EF3E4A';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText('START RACE  ▶', W * 0.5, btn.y + 27);
    ctx.restore();
  }

  function drawFinishOverlay(game, m) {
    const { state } = game;
    const player = game.getPlayerKart();
    const { W, H } = m;

    // Confetti shower
    ctx.save();
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }
    ctx.restore();

    if (state.resultsDelayTimer > 0) return;

    // Crisp 8-kart Finish Results Card positioned cleanly above the winning hero kart!
    const cw = 472;
    const ch = 404;
    const cx = W * 0.5 - cw * 0.5;
    const cy = 108;

    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, 22);
    ctx.fillStyle = 'rgba(20, 27, 52, 0.90)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudYellow;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Checkered victory header
    drawRoundedRect(ctx, cx + 16, cy + 12, cw - 32, 54, 14);
    ctx.fillStyle = player.rank === 1 ? PALETTE.hudYellow : PALETTE.hudCyan;
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 32px "Segoe UI", sans-serif';
    ctx.fillText(
      player.rank === 1 ? 'FINISH!  1ST PLACE' : `FINISH!  ${player.rank}${ordinalSuffix(player.rank)} PLACE`,
      W * 0.5,
      cy + 40,
    );

    // Key run stats: Total Time, Best Lap, Top Speed, Items Used
    const tel = game.getTelemetry();
    ctx.fillStyle = '#CFF3FF';
    ctx.font = '800 15px "Segoe UI", monospace';
    ctx.fillText(
      `TIME ${tel.raceTime}  •  BEST ${tel.bestLap}  •  TOP ${Math.round(player.topSpeedReachedKmh)} KM/H  •  USED ${tel.itemsUsed}`,
      W * 0.5,
      cy + 84,
    );

    // Full 8-kart standings table
    const sorted = [...state.karts].sort((a, b) => a.rank - b.rank);
    const startY = cy + 102;
    const rowH = 28;
    sorted.forEach((k, idx) => {
      const ry = startY + idx * rowH;
      drawRoundedRect(ctx, cx + 18, ry, cw - 36, 24, 8);
      ctx.fillStyle = k.isPlayer ? 'rgba(255, 210, 63, 0.28)' : 'rgba(255, 255, 255, 0.10)';
      ctx.fill();
      if (k.isPlayer) {
        ctx.strokeStyle = PALETTE.hudYellow;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = k.body;
      ctx.beginPath();
      ctx.arc(cx + 38, ry + 12, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = k.rank === 1 ? PALETTE.hudYellow : '#FFFFFF';
      ctx.font = '900 14px "Segoe UI", sans-serif';
      ctx.fillText(`${k.rank}${ordinalSuffix(k.rank)}`, cx + 54, ry + 12.5);
      ctx.fillText(`#${k.number} ${k.name}${k.isPlayer ? ' (YOU)' : ''}`, cx + 102, ry + 12.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#D6EEFF';
      ctx.font = '800 14px "Segoe UI", monospace';
      const tStr = k.finished
        ? game.formatFramesCentiseconds(k.finishFrame)
        : `+${Math.max(0.2, (sorted[0].totalDistanceM - k.totalDistanceM) / 36).toFixed(2)}s`;
      ctx.fillText(tStr, cx + cw - 30, ry + 12.5);
    });

    // Clean PLAY AGAIN button
    const btn = { id: 'restart', x: W * 0.5 - 122, y: cy + ch - 56, w: 244, h: 44 };
    state.activeButtons.push(btn);
    drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = '#19C98C';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 21px "Segoe UI", sans-serif';
    ctx.fillText('PLAY AGAIN  ↻', W * 0.5, btn.y + 23);
    ctx.restore();
  }

  function drawSpeedLines(player, m, elapsed) {
    const isBoost = player.boostTimer > 0;
    if (!isBoost && player.speedKmh < 115) return;
    const { W, H } = m;
    const cx = W * 0.5;
    const cy = H * 0.45;
    ctx.save();
    ctx.strokeStyle = isBoost ? 'rgba(255, 255, 255, 0.56)' : 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = isBoost ? 3.5 : 2.5;
    ctx.lineCap = 'round';
    const rays = isBoost ? 18 : 14;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + Math.sin(elapsed * 8 + i) * 0.03;
      // Keep non-boost peripheral streaks near outer edges so center action stays crystal clear
      const baseR = isBoost ? 0.44 : 0.52;
      const r0 = Math.min(W, H) * baseR + ((i * 23) % 36);
      const r1 = Math.max(W, H) * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderFrame(game, isMuted) {
    const { state, track } = game;
    const player = game.getPlayerKart();
    state.activeButtons = [];

    const m = getCameraMetrics();
    const shakeX = state.cameraShake > 0 ? Math.sin(state.elapsed * 70) * state.cameraShake : 0;
    const shakeY = state.cameraShake > 0 ? Math.cos(state.elapsed * 63) * state.cameraShake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawSkyAndCoastalHorizon(m, player.s, state.elapsed);
    const proj = buildRoadProjection(track, player, m);
    drawRoadSurface(track, proj, state, m);
    drawDepthSortedEntities(track, proj, state, m);

    // Final-lap floating confetti during Shot 3 & Finish
    if (state.confetti.length > 0 && state.phase === 'racing') {
      for (const c of state.confetti) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
        ctx.restore();
      }
    }

    ctx.restore();

    drawSpeedLines(player, m, state.elapsed);
    drawHudClusters(game, m, isMuted);

    if (state.phase === 'title') {
      drawTitleOverlay(game, m);
    } else if (state.phase === 'finished') {
      drawFinishOverlay(game, m);
    } else if (state.paused) {
      ctx.save();
      drawRoundedRect(ctx, m.W * 0.5 - 150, m.H * 0.5 - 52, 300, 104, 20);
      ctx.fillStyle = PALETTE.inkPanel;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.hudYellow;
      ctx.font = '900 34px "Segoe UI", sans-serif';
      ctx.fillText('PAUSED', m.W * 0.5, m.H * 0.5 - 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 16px "Segoe UI", sans-serif';
      ctx.fillText('Press P to Resume', m.W * 0.5, m.H * 0.5 + 26);
      ctx.restore();
    }
  }

  return { renderFrame };
}
