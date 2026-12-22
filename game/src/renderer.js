// High-craft sunlit coastal 2.5D HTML5 Canvas renderer for Solaris GP.
// Draws turquoise ocean & foam, coastal turf stripes, red-white curbs, racing line groove,
// wooden Canyon Cove shortcut, glowing item prisms, detailed multi-layer karts, start gantry,
// particles, speed lines, confetti, minimap, and bold arcade HUD.

import {
  DRIFT_TIERS,
  GAME_TITLE,
  ITEM_TYPES,
  PALETTE,
  RACE_CONFIG,
  TOTAL_LAPS,
  TRACK_NAME,
} from './config.js';
import { CURB_WIDTH, SHORTCUT_HALF_WIDTH, TRACK_HALF_WIDTH } from './track.js';

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function ordinalSuffix(rank) {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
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

function traceSmoothPolygon(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    if (i === 0) {
      const prev = pts[n - 1];
      ctx.moveTo((prev.x + p0.x) * 0.5, (prev.y + p0.y) * 0.5);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
  }
  ctx.closePath();
}

export function createGameRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });

  function worldToScreen(wx, wy, camera) {
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    return {
      x: (wx - camera.x) * camera.zoom + cx,
      y: (wy - camera.y) * camera.zoom + cy,
    };
  }

  function drawCoastalTerrain(track, elapsed) {
    const { width, height } = track.bounds;

    // 1. Sparkling full-bleed turquoise ocean gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, width, height);
    oceanGrad.addColorStop(0, '#1daed0');
    oceanGrad.addColorStop(0.5, '#29c4de');
    oceanGrad.addColorStop(1, '#1997b8');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(-900, -900, width + 1800, height + 1800);

    // Subtle animated ocean wave crests
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const drift = Math.sin(elapsed * 1.4) * 18;
    for (let y = -300; y < height + 400; y += 115) {
      for (let x = -300; x < width + 400; x += 220) {
        const ox = x + ((y % 230) * 0.4) + drift;
        ctx.beginPath();
        ctx.moveTo(ox, y);
        ctx.quadraticCurveTo(ox + 34, y - 9, ox + 68, y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 2. Shallow turquoise reef & animated shoreline foam halo
    ctx.save();
    traceSmoothPolygon(ctx, track.islandPolygon);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(130, 238, 252, 0.55)';
    ctx.lineWidth = 110 + Math.sin(elapsed * 2.1) * 10;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(238, 252, 255, 0.85)';
    ctx.lineWidth = 34 + Math.sin(elapsed * 2.5 + 0.6) * 5;
    ctx.stroke();

    // 3. Golden sunlit coastal beach sand
    ctx.fillStyle = PALETTE.sandLight;
    ctx.fill();
    ctx.strokeStyle = PALETTE.sandWarm;
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();

    // 4. Lush sunlit emerald coastal turf with diagonal stadium mow stripes
    ctx.save();
    traceSmoothPolygon(ctx, track.turfPolygon);
    ctx.fillStyle = PALETTE.grassLight;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = PALETTE.grassStripe;
    ctx.rotate(-0.35);
    for (let sx = -1200; sx < 4200; sx += 96) {
      ctx.fillRect(sx, -1200, 48, 5200);
    }
    ctx.restore();

    // Soft coastal turf border bevel
    ctx.save();
    traceSmoothPolygon(ctx, track.turfPolygon);
    ctx.strokeStyle = PALETTE.grassShadow;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();

    // 5. Infield sparkling turquoise lagoon
    const lag = track.props.lagoon;
    ctx.save();
    ctx.translate(lag.x, lag.y);
    ctx.rotate(lag.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, lag.rx + 20, lag.ry + 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sandLight;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, lag.rx, lag.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#28c6e0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 6;
    ctx.stroke();
    // Sun sparkles on lagoon
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-45, -22, 34, 10, -0.1, 0, Math.PI * 2);
    ctx.ellipse(52, 18, 24, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function traceClosedSamples(samples) {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i++) {
      ctx.lineTo(samples[i].x, samples[i].y);
    }
    ctx.closePath();
  }

  function traceOffsetSamples(samples, offset) {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i].x + samples[i].nx * offset;
      const y = samples[i].y + samples[i].ny * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawTrackAndCurbs(track, skidmarks) {
    const s = track.samples;
    const roadW = TRACK_HALF_WIDTH * 2;
    const curbOuterW = (TRACK_HALF_WIDTH + CURB_WIDTH) * 2;
    const curbMidOffset = TRACK_HALF_WIDTH + CURB_WIDTH * 0.5;

    // 1. Track base cast drop-shadow on grass/sand
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceClosedSamples(s);
    ctx.strokeStyle = 'rgba(20, 45, 30, 0.24)';
    ctx.lineWidth = curbOuterW + 20;
    ctx.stroke();

    // 2. Razor-sharp alternating RED-AND-WHITE racing curbs along BOTH track edges
    ctx.lineCap = 'butt';
    for (const side of [-1, 1]) {
      traceOffsetSamples(s, side * curbMidOffset);
      ctx.strokeStyle = PALETTE.curbWhite;
      ctx.lineWidth = CURB_WIDTH + 2;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.curbRed;
      ctx.lineWidth = CURB_WIDTH + 2;
      ctx.setLineDash([34, 34]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. Main sunlit warm-slate asphalt surface
    ctx.lineCap = 'round';
    traceClosedSamples(s);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = roadW;
    ctx.stroke();

    // Subtle sunlit inner sheen
    ctx.strokeStyle = PALETTE.asphaltLight;
    ctx.lineWidth = roadW - 18;
    ctx.stroke();

    // 4. High-contrast crisp white track edge lines
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.94)';
    ctx.lineWidth = roadW - 3;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = roadW - 11;
    ctx.stroke();

    // 5. Optimal apex-hugging rubberized racing line groove (teaches racing lines!)
    ctx.beginPath();
    ctx.moveTo(s[0].idealX, s[0].idealY);
    for (let i = 1; i < s.length; i++) {
      ctx.lineTo(s[i].idealX, s[i].idealY);
    }
    ctx.closePath();
    ctx.strokeStyle = PALETTE.racingGroove;
    ctx.lineWidth = 34;
    ctx.stroke();

    // 6. Subtle dashed lane centerline
    traceClosedSamples(s);
    ctx.strokeStyle = 'rgba(255, 248, 225, 0.28)';
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 36]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 7. Starting grid boxes painted behind the Start/Finish line
    for (let slot = 0; slot < 6; slot++) {
      const row = Math.floor(slot / 2);
      const col = slot % 2 === 0 ? -1 : 1;
      const backIdx = (s.length - Math.round((0.018 + row * 0.016) * s.length)) % s.length;
      const ref = s[backIdx];
      const gx = ref.x + ref.nx * (col * 42);
      const gy = ref.y + ref.ny * (col * 42);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(ref.angle);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(16, -20);
      ctx.lineTo(28, -20);
      ctx.lineTo(28, 20);
      ctx.lineTo(16, 20);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Bold painted checkered Start/Finish strip extending cleanly outside the gantry
    const startRef = s[0];
    ctx.save();
    ctx.translate(startRef.x, startRef.y);
    ctx.rotate(startRef.angle);
    const cols = 4;
    const rows = 14;
    const cellW = 14;
    const cellH = (TRACK_HALF_WIDTH * 2) / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = (c + r) % 2 === 0 ? '#ffffff' : '#18212d';
        ctx.fillRect(-cols * cellW * 0.5 + c * cellW, -TRACK_HALF_WIDTH + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();

    // 9. Drift rubber skidmarks on asphalt
    for (let i = 0; i < skidmarks.length; i++) {
      const m = skidmarks[i];
      ctx.fillStyle = `rgba(22, 26, 34, ${m.alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShortcutAndBoostPads(track, elapsed) {
    const sc = track.shortcutSamples;

    // 1. Canyon Cove Cutoff: sunlit sandy apron + wooden coastal boardwalk bridge!
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Golden sand approach apron
    ctx.beginPath();
    ctx.moveTo(sc[0].x, sc[0].y);
    for (let i = 1; i < sc.length; i++) ctx.lineTo(sc[i].x, sc[i].y);
    ctx.strokeStyle = PALETTE.sandWarm;
    ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2 + 34;
    ctx.stroke();

    // Wooden boardwalk rail shadow + deck
    ctx.strokeStyle = 'rgba(42, 26, 12, 0.35)';
    ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2 + 10;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.boardwalkDark;
    ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2 + 4;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.boardwalk;
    ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2 - 10;
    ctx.stroke();

    // Individual wooden planks & painted golden shortcut arrows
    for (let i = 2; i < sc.length - 2; i += 2) {
      const pt = sc[i];
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.strokeStyle = 'rgba(110, 68, 28, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -SHORTCUT_HALF_WIDTH + 6);
      ctx.lineTo(0, SHORTCUT_HALF_WIDTH - 6);
      ctx.stroke();

      // Side wooden posts every few planks
      if (i % 6 === 0) {
        ctx.fillStyle = '#fff3d6';
        ctx.strokeStyle = '#7c4d1e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -SHORTCUT_HALF_WIDTH + 1, 5.5, 0, Math.PI * 2);
        ctx.arc(0, SHORTCUT_HALF_WIDTH - 1, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // "SHORTCUT" entrance chevron sign painted on the entry apron
    const entry = sc[4];
    ctx.save();
    ctx.translate(entry.x, entry.y);
    ctx.rotate(entry.angle);
    ctx.fillStyle = '#ffb703';
    ctx.strokeStyle = '#182433';
    ctx.lineWidth = 3;
    for (let k = -1; k <= 1; k++) {
      const ox = k * 20;
      ctx.beginPath();
      ctx.moveTo(ox - 8, -18);
      ctx.lineTo(ox + 10, 0);
      ctx.lineTo(ox - 8, 18);
      ctx.lineTo(ox - 16, 18);
      ctx.lineTo(ox + 2, 0);
      ctx.lineTo(ox - 16, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // 2. Animated neon-cyan & gold Boost Pads
    for (const pad of track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const hw = pad.length * 0.5;
      const hh = pad.width * 0.5;

      drawRoundedRect(ctx, -hw, -hh, pad.length, pad.width, 8);
      ctx.fillStyle = '#142438';
      ctx.fill();
      ctx.strokeStyle = pad.isShortcut ? '#ffd60a' : '#00f5d4';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      const phase = (elapsed * 4.5) % 1;
      for (let c = 0; c < 3; c++) {
        const cx = -hw + 18 + c * 28;
        const pulse = 0.55 + 0.45 * Math.sin((phase * 3 - c) * Math.PI * 0.9);
        ctx.fillStyle = pad.isShortcut
          ? `rgba(255, 214, 10, ${pulse.toFixed(2)})`
          : `rgba(0, 245, 212, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(cx - 8, -hh + 7);
        ctx.lineTo(cx + 12, 0);
        ctx.lineTo(cx - 8, hh - 7);
        ctx.lineTo(cx - 15, hh - 7);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 15, -hh + 7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawScenicProps(track, elapsed) {
    const { grandstands, boulders, umbrellas, lighthouse, boats, palms } = track.props;

    // 1. Sailboats gently bobbing on the turquoise sea
    for (const b of boats) {
      ctx.save();
      ctx.translate(b.x + Math.sin(elapsed + b.x) * 4, b.y + Math.cos(elapsed * 0.9 + b.y) * 3);
      ctx.rotate(b.angle);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(-18, 0, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#183046';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(6, -13, -18, -9);
      ctx.lineTo(-18, 9);
      ctx.quadraticCurveTo(6, 13, 22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(8, -1);
      ctx.lineTo(-12, -16);
      ctx.lineTo(-10, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Terracotta coastal boulders
    for (const rock of boulders) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = 'rgba(30, 38, 28, 0.24)';
      ctx.beginPath();
      ctx.ellipse(9, 10, rock.rx, rock.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cliffShade;
      ctx.beginPath();
      ctx.ellipse(0, 0, rock.rx, rock.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cliffTop;
      ctx.beginPath();
      ctx.ellipse(-6, -6, rock.rx * 0.78, rock.ry * 0.74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Cheering coastal grandstands with original fictional sponsor banners
    const fanColors = ['#ff3838', '#ffd60a', '#00c6ff', '#ffffff', '#ff7b00', '#00e676'];
    for (const g of grandstands) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      const hw = g.width * 0.5;
      const hd = g.depth * 0.5;

      // Cast shadow
      ctx.fillStyle = 'rgba(18, 35, 24, 0.28)';
      drawRoundedRect(ctx, -hw + 12, -hd + 12, g.width, g.depth, 10);
      ctx.fill();

      // Bleacher base
      drawRoundedRect(ctx, -hw, -hd, g.width, g.depth, 10);
      ctx.fillStyle = '#e8eef5';
      ctx.fill();
      ctx.strokeStyle = '#1b2b3b';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Spectator rows
      for (let r = 0; r < 2; r++) {
        const sy = -hd + 16 + r * 17;
        for (let sx = -hw + 16; sx < hw - 14; sx += 16) {
          const bounce = Math.sin(elapsed * 5 + sx * 0.2 + r) * 1.5;
          ctx.fillStyle = fanColors[Math.abs(Math.floor(sx + r * 3)) % fanColors.length];
          ctx.beginPath();
          ctx.arc(sx, sy + bounce, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Bright awning roof strip on back edge
      drawRoundedRect(ctx, -hw + 4, -hd - 8, g.width - 8, 22, 6);
      ctx.fillStyle = g.roofColor;
      ctx.fill();
      ctx.strokeStyle = '#1b2b3b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.translate(0, -hd + 3);
      if (Math.abs(g.angle) > Math.PI * 0.5) {
        ctx.rotate(Math.PI);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.label, 0, 0);
      ctx.restore();
      ctx.restore();
    }

    // 4. Striped beach umbrellas
    for (const u of umbrellas) {
      ctx.save();
      ctx.translate(u.x, u.y);
      ctx.fillStyle = 'rgba(40, 32, 18, 0.24)';
      ctx.beginPath();
      ctx.arc(8, 8, u.r, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = k % 2 === 0 ? u.c1 : u.c2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, u.r, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#203040';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, u.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Coastal red-and-white Lighthouse
    ctx.save();
    ctx.translate(lighthouse.x, lighthouse.y);
    ctx.fillStyle = 'rgba(20, 35, 30, 0.28)';
    ctx.beginPath();
    ctx.ellipse(18, 16, 40, 26, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff9f0';
    ctx.strokeStyle = '#1b2a38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, lighthouse.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(0, 0, lighthouse.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(0, 0, lighthouse.radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Swaying sunlit tropical palm trees with angled shadows
    for (const p of palms) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.scale, p.scale);
      const sway = Math.sin(elapsed * 1.8 + p.x * 0.01) * 0.05;
      // Angled frond shadow
      ctx.save();
      ctx.translate(16, 16);
      ctx.rotate(p.rot + sway);
      ctx.fillStyle = 'rgba(22, 48, 28, 0.22)';
      for (let f = 0; f < 6; f++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.ellipse(22, 0, 22, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Trunk cap
      ctx.fillStyle = '#9c6638';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      // Lush green fronds
      ctx.rotate(p.rot + sway);
      for (let f = 0; f < 6; f++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = f % 2 === 0 ? '#2ec44d' : '#40d95c';
        ctx.strokeStyle = '#1c7c32';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(16, -12, 38, -2);
        ctx.quadraticCurveTo(18, 12, 0, 0);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#c98e4b';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawItemIcon(ctx2d, itemId, radius) {
    if (itemId === 'TURBO_POD') {
      // Twin golden-orange thruster flame icon
      ctx2d.fillStyle = '#ff6b00';
      ctx2d.strokeStyle = '#182433';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.moveTo(radius * 0.85, 0);
      ctx2d.lineTo(-radius * 0.25, -radius * 0.65);
      ctx2d.lineTo(-radius * 0.65, -radius * 0.28);
      ctx2d.lineTo(-radius * 0.45, 0);
      ctx2d.lineTo(-radius * 0.65, radius * 0.28);
      ctx2d.lineTo(-radius * 0.25, radius * 0.65);
      ctx2d.closePath();
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = '#ffe066';
      ctx2d.beginPath();
      ctx2d.arc(radius * 0.1, 0, radius * 0.26, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (itemId === 'RIPPLE_ORB') {
      // Electric-cyan concentric wave orb
      ctx2d.fillStyle = '#00c6ff';
      ctx2d.strokeStyle = '#132030';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.strokeStyle = '#ffffff';
      ctx2d.lineWidth = 2.4;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, radius * 0.44, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.fillStyle = '#ffffff';
      ctx2d.beginPath();
      ctx2d.arc(-radius * 0.2, -radius * 0.2, radius * 0.16, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (itemId === 'FOAM_SLICK') {
      // Iridescent sea-foam bubbly canister/puddle
      ctx2d.fillStyle = '#20df99';
      ctx2d.strokeStyle = '#132030';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.arc(-radius * 0.24, radius * 0.1, radius * 0.48, 0, Math.PI * 2);
      ctx2d.arc(radius * 0.28, radius * 0.08, radius * 0.42, 0, Math.PI * 2);
      ctx2d.arc(0, -radius * 0.25, radius * 0.44, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = '#eafff5';
      ctx2d.beginPath();
      ctx2d.arc(-radius * 0.18, -radius * 0.25, radius * 0.16, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (itemId === 'SUN_SHIELD') {
      // Radiant golden 6-point sun prism star
      ctx2d.fillStyle = '#ffd60a';
      ctx2d.strokeStyle = '#182433';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      for (let i = 0; i < 12; i++) {
        const r = i % 2 === 0 ? radius * 0.88 : radius * 0.44;
        const a = (i * Math.PI) / 6 - Math.PI / 2;
        if (i === 0) ctx2d.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx2d.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx2d.closePath();
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = '#ffffff';
      ctx2d.beginPath();
      ctx2d.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }

  function drawItemBoxesAndHazards(track, state) {
    const elapsed = state.elapsed;

    // 1. Foam Slick hazards on track
    for (const slick of state.hazards) {
      ctx.save();
      ctx.translate(slick.x, slick.y);
      ctx.fillStyle = 'rgba(18, 42, 34, 0.25)';
      ctx.beginPath();
      ctx.ellipse(4, 5, slick.radius * 1.15, slick.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#20df99';
      ctx.strokeStyle = '#0f3d2e';
      ctx.lineWidth = 3;
      const w = Math.sin(slick.wobble) * 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, slick.radius + w, slick.radius * 0.82 - w * 0.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Foam bubbles
      ctx.fillStyle = '#d8ffef';
      ctx.beginPath();
      ctx.arc(-8, -5, 6.5, 0, Math.PI * 2);
      ctx.arc(9, 4, 5.5, 0, Math.PI * 2);
      ctx.arc(2, -9, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Floating faceted Item Prisms with ground shadows
    for (const box of track.itemBoxes) {
      if (box.respawnTimer > 0) continue;
      const bob = Math.sin(elapsed * 3.8 + box.bobPhase) * 4.5;
      const rot = elapsed * 1.6 + box.bobPhase;

      ctx.save();
      ctx.translate(box.x, box.y);

      // Ground shadow
      ctx.fillStyle = 'rgba(12, 22, 36, 0.34)';
      ctx.beginPath();
      ctx.ellipse(3, 12, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing ring beneath
      ctx.strokeStyle = box.isBonus ? 'rgba(255, 214, 10, 0.65)' : 'rgba(0, 229, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, bob, 22 + Math.sin(elapsed * 6 + box.bobPhase) * 2, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating prism body
      ctx.translate(0, bob);
      ctx.save();
      ctx.rotate(rot);
      const sz = 16;
      drawRoundedRect(ctx, -sz, -sz, sz * 2, sz * 2, 5);
      const grad = ctx.createLinearGradient(-sz, -sz, sz, sz);
      if (box.isBonus) {
        grad.addColorStop(0, '#fff3b0');
        grad.addColorStop(0.5, '#ffb703');
        grad.addColorStop(1, '#ff6b00');
      } else {
        grad.addColorStop(0, '#80ffdb');
        grad.addColorStop(0.5, '#00c6ff');
        grad.addColorStop(1, '#ffb703');
      }
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#132030';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // Crisp '?' icon upright for instant readability at thumbnail size
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#132030';
      ctx.lineWidth = 4;
      ctx.font = '900 21px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('?', 0, 1);
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }

    // 3. Flying Ripple Orbs (homing electric-cyan wave spheres with trail)
    for (const orb of state.projectiles) {
      ctx.save();
      ctx.translate(orb.x, orb.y);
      // Glowing tail wake
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-Math.cos(orb.angle) * 44, -Math.sin(orb.angle) * 44);
      ctx.stroke();

      const pulseR = orb.radius + Math.sin(orb.pulse) * 3;
      ctx.fillStyle = 'rgba(0, 229, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, pulseR + 9, 0, Math.PI * 2);
      ctx.fill();

      drawItemIcon(ctx, 'RIPPLE_ORB', pulseR * 1.15);
      ctx.restore();
    }

    // 4. Expanding impact shockwave ripples
    for (const r of state.ripples) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 6 * alpha + 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawKartDetailed(kart, elapsed) {
    ctx.save();
    ctx.translate(kart.x, kart.y);

    // Contact shadow stays on ground while kart hops!
    ctx.save();
    ctx.translate(6, 7);
    ctx.rotate(kart.heading + kart.driftSlipAngle + kart.spinAngle);
    ctx.fillStyle = 'rgba(12, 20, 32, 0.36)';
    drawRoundedRect(ctx, -26, -17, 52, 34, 11);
    ctx.fill();
    ctx.restore();

    // Post-hit invulnerability shimmer (only after spin ends)
    if (kart.invulnTimer > 0 && kart.spinTimer <= 0 && Math.floor(elapsed * 16) % 2 === 0) {
      ctx.globalAlpha = 0.65;
    }

    // Sun Shield golden aura ring
    if (kart.shieldTimer > 0) {
      ctx.save();
      const auraR = 35 + Math.sin(elapsed * 14) * 3.5;
      const g = ctx.createRadialGradient(0, 0, 12, 0, 0, auraR);
      g.addColorStop(0, 'rgba(255, 238, 120, 0.12)');
      g.addColorStop(0.75, 'rgba(255, 196, 0, 0.45)');
      g.addColorStop(1, 'rgba(255, 183, 3, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, auraR - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Apply hop lift & heading/drift/spin rotation
    ctx.translate(0, -kart.hopHeight);
    ctx.rotate(kart.heading + kart.driftSlipAngle + kart.spinAngle);

    // Dramatic directional drift spark fan streaking from rear tires!
    if (kart.drifting) {
      const tier = kart.driftTier > 0 ? DRIFT_TIERS[kart.driftTier - 1] : null;
      const outerColor = tier ? tier.sparkColor : '#ffe066';
      const innerColor = tier ? tier.coreColor : '#ffffff';
      ctx.save();
      for (const wy of [-16, 16]) {
        // Glowing wheel spark flare
        ctx.fillStyle = outerColor;
        ctx.beginPath();
        ctx.arc(-18, wy, tier ? 8 + tier.id * 2.5 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = innerColor;
        ctx.beginPath();
        ctx.arc(-18, wy, tier ? 4.5 + tier.id : 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Streaking spark rays
        const rays = tier ? 5 + tier.id : 3;
        ctx.lineCap = 'round';
        for (let r = 0; r < rays; r++) {
          const spread = ((r - (rays - 1) * 0.5) * 0.24) - kart.driftDir * 0.22;
          const len = (tier ? 26 + tier.id * 10 : 18) + ((r * 13 + Math.floor(elapsed * 40)) % 14);
          ctx.strokeStyle = r % 2 === 0 ? outerColor : innerColor;
          ctx.lineWidth = r % 2 === 0 ? 3.4 : 2.2;
          ctx.beginPath();
          ctx.moveTo(-18, wy);
          ctx.lineTo(-18 - Math.cos(spread) * len, wy - Math.sin(spread) * len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Exhaust boost flame cones directly behind twin pipes
    if (kart.boostTimer > 0 || kart.shieldTimer > 0) {
      const flicker = 16 + Math.sin(elapsed * 55) * 6;
      for (const py of [-7, 7]) {
        ctx.fillStyle = kart.shieldTimer > 0 ? '#ffd60a' : '#ff6b00';
        ctx.beginPath();
        ctx.moveTo(-24, py - 4.5);
        ctx.lineTo(-24 - flicker * 1.45, py);
        ctx.lineTo(-24, py + 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.moveTo(-24, py - 2.3);
        ctx.lineTo(-24 - flicker * 0.85, py);
        ctx.lineTo(-24, py + 2.3);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 4 rubber racing tires (front tires visibly turn with steerVisual!)
    const drawWheel = (wx, wy, wLen, wThick, steerAng) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(steerAng);
      drawRoundedRect(ctx, -wLen * 0.5, -wThick * 0.5, wLen, wThick, 3);
      ctx.fillStyle = '#1b222c';
      ctx.fill();
      ctx.strokeStyle = '#0c1118';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#5c6a7d';
      ctx.fillRect(-wLen * 0.25, -wThick * 0.22, wLen * 0.5, wThick * 0.44);
      ctx.restore();
    };
    drawWheel(-14, -17, 14, 7.5, 0);
    drawWheel(-14, 17, 14, 7.5, 0);
    drawWheel(14, -15.5, 12.5, 6.8, kart.steerVisual * 0.38);
    drawWheel(14, 15.5, 12.5, 6.8, kart.steerVisual * 0.38);

    // Twin chrome exhaust pipes
    ctx.fillStyle = '#9aa8ba';
    ctx.strokeStyle = '#182433';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-26, -10, 7, 5);
    ctx.strokeRect(-26, -10, 7, 5);
    ctx.fillRect(-26, 5, 7, 5);
    ctx.strokeRect(-26, 5, 7, 5);

    // Aerodynamic lower sidepods & main kart chassis
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.quadraticCurveTo(25, -10, 12, -13);
    ctx.lineTo(-18, -15);
    ctx.quadraticCurveTo(-24, -14, -24, -7);
    ctx.lineTo(-24, 7);
    ctx.quadraticCurveTo(-24, 14, -18, 15);
    ctx.lineTo(12, 13);
    ctx.quadraticCurveTo(25, 10, 26, 0);
    ctx.closePath();
    ctx.fillStyle = kart.body;
    ctx.fill();
    ctx.strokeStyle = '#132030';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Crisp racing center stripe & nose accent
    ctx.fillStyle = kart.accent;
    ctx.fillRect(-16, -4.2, 34, 8.4);

    // Rear aerodynamic spoiler wing
    drawRoundedRect(ctx, -25, -16, 7, 32, 3);
    ctx.fillStyle = kart.trim;
    ctx.fill();
    ctx.strokeStyle = '#132030';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cockpit tub
    ctx.fillStyle = '#1c2633';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 10, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glossy driver helmet + visor
    ctx.fillStyle = kart.helmet;
    ctx.strokeStyle = '#132030';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-1, 0, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = kart.visor;
    ctx.beginPath();
    ctx.arc(2.5, 0, 5.6, -0.85, 0.85);
    ctx.closePath();
    ctx.fill();

    // Helmet sunlit highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(-3.5, -3.2, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Nose racing number badge
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(14, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#132030';
    ctx.font = '900 8px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.number), 14, 0.5);

    ctx.restore();

    // Overhead spin-out telegraph ring & stars when hit
    if (kart.spinTimer > 0) {
      ctx.save();
      ctx.translate(kart.x, kart.y - 34);
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = elapsed * 9 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = i % 2 === 0 ? '#ffd60a' : '#00e5ff';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 22, Math.sin(a) * 9, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp player indicator chevron & name tag (and subtle rival number tags)
    ctx.save();
    ctx.translate(kart.x, kart.y - 30 - kart.hopHeight);
    if (kart.isPlayer) {
      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = '#132030';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStartGantry(track, state) {
    const startRef = track.samples[0];
    ctx.save();
    ctx.translate(startRef.x, startRef.y);
    ctx.rotate(startRef.angle);

    const span = TRACK_HALF_WIDTH + CURB_WIDTH + 22;

    // Ground shadow cast across road
    ctx.fillStyle = 'rgba(15, 25, 38, 0.24)';
    ctx.fillRect(14, -span, 26, span * 2);

    // Side steel support pylons
    ctx.fillStyle = '#e6edf5';
    ctx.strokeStyle = '#132030';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -14, -span - 14, 28, 22, 5);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, -14, span - 8, 28, 22, 5);
    ctx.fill();
    ctx.stroke();

    // Elevated overhead bridge arch spanning the circuit
    drawRoundedRect(ctx, -18, -span, 36, span * 2, 8);
    ctx.fillStyle = '#18283c';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Checkered trim strips along gantry edges
    for (let y = -span + 10; y < span - 14; y += 14) {
      ctx.fillStyle = Math.floor((y + span) / 14) % 2 === 0 ? '#ffffff' : '#ff3b30';
      ctx.fillRect(-16, y, 7, 14);
      ctx.fillRect(9, y, 7, 14);
    }

    // Center title plate & 3 illuminated Start Lights!
    drawRoundedRect(ctx, -14, -68, 28, 136, 6);
    ctx.fillStyle = '#0e1926';
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Determine light colors based on phase / countdownTimer
    const lightY = [-40, 0, 40];
    for (let i = 0; i < 3; i++) {
      let color = '#2b3a4a';
      let glow = null;
      if (state.phase === 'countdown') {
        if (state.countdownTimer > 2.0 && i === 0) {
          color = '#ff3b30';
          glow = 'rgba(255, 59, 48, 0.7)';
        } else if (state.countdownTimer <= 2.0 && state.countdownTimer > 1.0 && i <= 1) {
          color = i === 0 ? '#ff3b30' : '#ffb703';
          glow = 'rgba(255, 183, 3, 0.75)';
        } else if (state.countdownTimer <= 1.0) {
          color = i < 2 ? '#ffb703' : '#00e676';
          glow = 'rgba(0, 230, 118, 0.75)';
        }
      } else if (state.phase === 'racing' || state.phase === 'finished') {
        color = '#00e676';
        glow = 'rgba(0, 230, 118, 0.65)';
      } else {
        // Title screen: iconic red-amber-green ready lights
        color = i === 0 ? '#ff3b30' : i === 1 ? '#ffb703' : '#00e676';
        glow = 'rgba(255, 200, 60, 0.45)';
      }

      if (glow) {
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, lightY[i], 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, lightY[i], 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawEffectsAndParticles(state) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.45 + alpha * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSpeedLines(player, elapsed) {
    if (player.boostTimer <= 0 && player.shieldTimer <= 0) return;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    ctx.save();
    ctx.strokeStyle = player.shieldTimer > 0 ? 'rgba(255, 224, 102, 0.55)' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    const rays = 20;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + Math.sin(elapsed * 8 + i) * 0.04;
      const r0 = Math.min(W, H) * 0.40 + ((i * 29) % 45);
      const r1 = Math.max(W, H) * 0.68;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMinimap(track, karts) {
    const W = canvas.width;
    const mapW = 192;
    const mapH = 136;
    const mx = W - mapW - 22;
    const my = 128;

    ctx.save();
    drawRoundedRect(ctx, mx, my, mapW, mapH, 16);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const scale = Math.min((mapW - 26) / track.bounds.width, (mapH - 24) / track.bounds.height);
    const ox = mx + (mapW - track.bounds.width * scale) * 0.5;
    const oy = my + (mapH - track.bounds.height * scale) * 0.5;

    // Shortcut dashed golden arc on minimap
    ctx.beginPath();
    track.shortcutSamples.forEach((pt, idx) => {
      const px = ox + pt.x * scale;
      const py = oy + pt.y * scale;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Main track loop
    ctx.beginPath();
    track.samples.forEach((pt, idx) => {
      const px = ox + pt.x * scale;
      const py = oy + pt.y * scale;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#4f5d70';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Start line marker
    const s0 = track.samples[0];
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(ox + s0.x * scale - 3, oy + s0.y * scale - 6, 6, 12);

    // Kart dots (draw rivals first, player on top)
    for (const k of karts) {
      if (k.isPlayer) continue;
      ctx.fillStyle = k.body;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox + k.x * scale, oy + k.y * scale, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const player = karts.find((k) => k.isPlayer);
    if (player) {
      const px = ox + player.x * scale;
      const py = oy + player.y * scale;
      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = '#132030';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHudOverlay(game, isMuted) {
    const { state, track } = game;
    const player = game.getPlayerKart();
    const W = canvas.width;
    const H = canvas.height;

    // 1. Top-Left Arcade Race Panel: Position + Lap + Timer
    ctx.save();
    drawRoundedRect(ctx, 22, 18, 286, 94, 18);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.86)';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Position badge
    const rankColor =
      player.rank === 1 ? '#ffd60a' : player.rank === 2 ? '#e2e8f0' : player.rank === 3 ? '#ff9f43' : '#7dd3fc';
    ctx.fillStyle = rankColor;
    ctx.font = '900 54px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(player.rank), 40, 82);

    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillText(ordinalSuffix(player.rank), 74, 62);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('/ 6', 76, 82);

    // Divider line
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(122, 32, 2, 66);

    // Lap counter & Timer
    ctx.fillStyle = '#7cf3ff';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText(`LAP ${player.lap}/${TOTAL_LAPS}`, 140, 56);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px "Segoe UI", monospace';
    ctx.fillText(formatTime(state.raceTime), 140, 88);

    // Live track title pill underneath (dynamically sized so text never clips!)
    const trackPillText = `${GAME_TITLE}  •  ${TRACK_NAME}`;
    ctx.font = '900 13px "Segoe UI", sans-serif';
    const trackPillW = Math.ceil(ctx.measureText(trackPillText).width) + 28;
    drawRoundedRect(ctx, 22, 120, trackPillW, 30, 10);
    ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#132030';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#132030';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(trackPillText, 36, 135);
    ctx.restore();

    // 2. Top-Right Held Item Box
    ctx.save();
    const boxSize = 94;
    const bx = W - boxSize - 22;
    const by = 18;
    drawRoundedRect(ctx, bx, by, boxSize, boxSize, 18);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.86)';
    ctx.fill();
    ctx.strokeStyle = player.heldItem ? ITEM_TYPES[player.heldItem].glow : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    if (player.heldItem) {
      const spec = ITEM_TYPES[player.heldItem];
      ctx.save();
      ctx.translate(bx + boxSize * 0.5, by + 40);
      drawItemIcon(ctx, player.heldItem, 27);
      ctx.restore();
      ctx.fillStyle = spec.glow;
      ctx.font = '900 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(spec.shortName, bx + boxSize * 0.5, by + 81);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '900 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ITEM', bx + boxSize * 0.5, by + 48);
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.fillText('[E / SHIFT]', bx + boxSize * 0.5, by + 68);
    }

    // Mute button to left of Item Box
    const muteBtn = { id: 'mute', x: bx - 50, y: by, w: 40, h: 40 };
    state.activeButtons.push(muteBtn);
    drawRoundedRect(ctx, muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h, 12);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = isMuted ? '#ff6b6b' : '#7cf3ff';
    ctx.font = '900 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isMuted ? 'OFF' : 'SFX', muteBtn.x + 20, muteBtn.y + 20);
    ctx.restore();

    // 3. Minimap below item slot
    drawMinimap(track, state.karts);

    // 4. Bottom-Right Speedometer + Drift Boost Gauge
    ctx.save();
    const sw = 216;
    const sh = 74;
    const sx = W - sw - 22;
    const sy = H - sh - 20;
    drawRoundedRect(ctx, sx, sy, sw, sh, 16);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.86)';
    ctx.fill();
    ctx.strokeStyle = player.boostTimer > 0 ? '#ffd60a' : '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    const kmh = Math.max(0, Math.round(player.speed * 0.285));
    ctx.fillStyle = player.boostTimer > 0 ? '#ffd60a' : '#ffffff';
    ctx.font = '900 34px "Segoe UI", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(kmh).padStart(3, '0'), sx + 16, sy + 42);
    ctx.fillStyle = '#7cf3ff';
    ctx.font = '900 13px "Segoe UI", sans-serif';
    ctx.fillText('KM/H', sx + 94, sy + 40);

    // Drift charge / boost bar
    const barX = sx + 16;
    const barY = sy + 52;
    const barW = sw - 32;
    const barH = 12;
    drawRoundedRect(ctx, barX, barY, barW, barH, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();

    let fillFrac = 0;
    let barColor = '#29e7ff';
    if (player.boostTimer > 0) {
      fillFrac = Math.min(1, player.boostTimer / 1.1);
      barColor = '#ffd60a';
    } else if (player.drifting) {
      fillFrac = Math.min(1, player.driftTime / 1.9);
      barColor = player.driftTier > 0 ? DRIFT_TIERS[player.driftTier - 1].sparkColor : '#7cf3ff';
    } else {
      fillFrac = Math.min(1, Math.max(0, player.speed / 540));
      barColor = '#00e676';
    }
    if (fillFrac > 0.02) {
      drawRoundedRect(ctx, barX, barY, Math.max(10, barW * fillFrac), barH, 6);
      ctx.fillStyle = barColor;
      ctx.fill();
    }
    ctx.restore();

    // 5. Bottom-Left Compact Controls Pill (dynamically measured width)
    ctx.save();
    const ctrlText = 'WASD / Arrows: Drive   •   Space: Drift   •   E / Shift: Item   •   R: Restart';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    const ctrlW = Math.ceil(ctx.measureText(ctrlText).width) + 28;
    drawRoundedRect(ctx, 22, H - 48, ctrlW, 30, 10);
    ctx.fillStyle = 'rgba(18, 34, 52, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fffdf7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctrlText, 36, H - 33);
    ctx.restore();

    // 6. Center Countdown or Action Banner
    if (state.phase === 'countdown') {
      const sec = Math.ceil(state.countdownTimer);
      const label = sec > 0 ? String(sec) : 'GO!';
      const lightColor = sec >= 3 ? '#ff3b30' : sec === 2 ? '#ffb703' : '#00e676';
      ctx.save();
      // Top-center floating start lights bar + integrated crisp countdown number beside it
      drawRoundedRect(ctx, W * 0.5 - 148, 16, 296, 66, 18);
      ctx.fillStyle = 'rgba(18, 34, 52, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const lx = W * 0.5 - 98 + i * 56;
        const lit = (sec === 3 && i === 0) || (sec === 2 && i <= 1) || sec <= 1;
        const c = i === 0 ? '#ff3b30' : i === 1 ? '#ffb703' : '#00e676';
        ctx.fillStyle = lit ? c : '#2d3b4d';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(lx, 49, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Vertical divider + bold countdown numeral inside the gantry HUD pill (zero overlap with grandstands!)
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(W * 0.5 + 48, 28, 2, 42);

      ctx.font = '900 44px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#0e1926';
      ctx.lineWidth = 6;
      ctx.strokeText(label, W * 0.5 + 98, 51);
      ctx.fillStyle = lightColor;
      ctx.fillText(label, W * 0.5 + 98, 51);
      ctx.restore();
    } else if (state.bannerTimer > 0 && state.bannerText && state.phase === 'racing') {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 40px "Segoe UI", sans-serif';
      ctx.strokeStyle = '#132030';
      ctx.lineWidth = 8;
      ctx.strokeText(state.bannerText, W * 0.5, 62);
      ctx.fillStyle = state.bannerColor;
      ctx.fillText(state.bannerText, W * 0.5, 62);
      if (state.bannerSubtext) {
        ctx.font = '900 16px "Segoe UI", sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeText(state.bannerSubtext, W * 0.5, 94);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(state.bannerSubtext, W * 0.5, 94);
      }
      ctx.restore();
    }
  }

  function drawTitleOverlay(game) {
    const W = canvas.width;
    const H = canvas.height;
    ctx.save();

    // Compact vibrant title card at top-center so the sunlit starting grid stays 100% visible!
    const cardW = 470;
    const cardH = 205;
    const cx = W * 0.5 - cardW * 0.5;
    const cy = H * 0.5 + 75;

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(16, 32, 50, 0.90)';
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd60a';
    ctx.font = '900 44px "Segoe UI", sans-serif';
    ctx.fillText(GAME_TITLE, W * 0.5, cy + 54);

    ctx.fillStyle = '#7cf3ff';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText(`${TRACK_NAME}  •  3 LAPS  •  6 RACERS  •  COVE SHORTCUT`, W * 0.5, cy + 84);

    ctx.fillStyle = '#e8f4fa';
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.fillText('Drift corners for Turbo Sparks  •  Grab Item Prisms for Comebacks', W * 0.5, cy + 112);

    // Play CTA button
    const btn = { id: 'start', x: W * 0.5 - 120, y: cy + 134, w: 240, h: 52 };
    game.state.activeButtons.push(btn);
    drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = '#ff4757';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('START RACE  ▶', W * 0.5, btn.y + 27);
    ctx.restore();
  }

  function drawFinishOverlay(game) {
    const { state } = game;
    const player = game.getPlayerKart();
    const W = canvas.width;
    const H = canvas.height;

    // Celebratory multi-color confetti across screen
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

    // Crisp compact Podium & Standings card docked cleanly on right-center so the winning kart & checkered gantry stay 100% visible!
    const cardW = 440;
    const cardH = 376;
    const cx = Math.min(W - cardW - 228, W * 0.5 + 18);
    const cy = H * 0.5 - cardH * 0.5 + 16;
    const cardCenterX = cx + cardW * 0.5;

    ctx.save();
    drawRoundedRect(ctx, cx, cy, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(16, 32, 50, 0.91)';
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Checkered header ribbon
    drawRoundedRect(ctx, cx + 16, cy + 14, cardW - 32, 62, 14);
    ctx.fillStyle = player.rank === 1 ? '#ffd60a' : '#00c6ff';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#132030';
    ctx.font = '900 32px "Segoe UI", sans-serif';
    ctx.fillText(
      player.rank === 1 ? 'FINISH!  1ST PLACE' : `FINISH!  ${player.rank}${ordinalSuffix(player.rank)} PLACE`,
      cardCenterX,
      cy + 45,
    );

    // Race summary stats row
    ctx.fillStyle = '#7cf3ff';
    ctx.font = '800 14px "Segoe UI", monospace';
    const bestText = Number.isFinite(player.bestLapTime) ? formatTime(player.bestLapTime) : '--:--.--';
    ctx.fillText(
      `TIME ${formatTime(player.finishTime || state.raceTime)}   •   BEST LAP ${bestText}`,
      cardCenterX,
      cy + 98,
    );

    // Standings table for all 6 racers
    const sorted = [...state.karts].sort((a, b) => a.rank - b.rank);
    const rowStart = cy + 118;
    const rowH = 31;
    sorted.forEach((k, idx) => {
      const ry = rowStart + idx * rowH;
      drawRoundedRect(ctx, cx + 20, ry, cardW - 40, 26, 8);
      ctx.fillStyle = k.isPlayer ? 'rgba(255, 214, 10, 0.24)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      if (k.isPlayer) {
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Color swatch
      ctx.fillStyle = k.body;
      ctx.beginPath();
      ctx.arc(cx + 40, ry + 13, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = k.rank === 1 ? '#ffd60a' : '#ffffff';
      ctx.font = '900 14px "Segoe UI", sans-serif';
      ctx.fillText(`${k.rank}${ordinalSuffix(k.rank)}`, cx + 56, ry + 14);
      ctx.fillText(`${k.name}${k.isPlayer ? ' (YOU)' : ''}`, cx + 104, ry + 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#c8e4f4';
      ctx.font = '800 14px "Segoe UI", monospace';
      const tStr = k.finished ? formatTime(k.finishTime) : `+${((sorted[0].totalScore - k.totalScore) * 30).toFixed(2)}s`;
      ctx.fillText(tStr, cx + cardW - 34, ry + 14);
    });

    // Clean PLAY AGAIN button
    const btn = { id: 'restart', x: cardCenterX - 118, y: cy + cardH - 62, w: 236, h: 46 };
    state.activeButtons.push(btn);
    drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = '#00c46a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px "Segoe UI", sans-serif';
    ctx.fillText('PLAY AGAIN  ↻', cardCenterX, btn.y + 24);
    ctx.restore();
  }

  function renderFrame(game, isMuted) {
    const { state, track } = game;
    const player = game.getPlayerKart();
    state.activeButtons = [];

    const W = canvas.width;
    const H = canvas.height;
    ctx.save();

    // Camera transform with subtle boost/hit shake
    const shakeX = state.camera.shake > 0 ? Math.sin(state.elapsed * 70) * state.camera.shake : 0;
    const shakeY = state.camera.shake > 0 ? Math.cos(state.elapsed * 63) * state.camera.shake : 0;

    ctx.translate(W * 0.5 + shakeX, H * 0.5 + shakeY);
    ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.translate(-state.camera.x, -state.camera.y);

    // Layered sunlit world draw order
    drawCoastalTerrain(track, state.elapsed);
    drawTrackAndCurbs(track, state.skidmarks);
    drawShortcutAndBoostPads(track, state.elapsed);
    drawItemBoxesAndHazards(track, state);

    // Draw karts sorted cleanly by vertical y so overlapping karts stack naturally
    const sortedKarts = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sortedKarts) {
      drawKartDetailed(kart, state.elapsed);
    }

    drawEffectsAndParticles(state);
    drawStartGantry(track, state);
    drawScenicProps(track, state.elapsed);

    ctx.restore();

    // Screen-space speed lines, HUD, and overlays
    drawSpeedLines(player, state.elapsed);
    drawHudOverlay(game, isMuted);

    if (state.phase === 'title') {
      drawTitleOverlay(game);
    } else if (state.phase === 'finished') {
      drawFinishOverlay(game);
    } else if (state.paused) {
      ctx.save();
      drawRoundedRect(ctx, W * 0.5 - 150, H * 0.5 - 52, 300, 104, 20);
      ctx.fillStyle = 'rgba(16, 32, 50, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd60a';
      ctx.font = '900 32px "Segoe UI", sans-serif';
      ctx.fillText('PAUSED', W * 0.5, H * 0.5 - 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px "Segoe UI", sans-serif';
      ctx.fillText('Press P to Resume', W * 0.5, H * 0.5 + 24);
      ctx.restore();
    }
  }

  return { renderFrame, worldToScreen };
}
