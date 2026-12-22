// Original comeback item system: position-weighted item rolls, Turbo Pod,
// Ripple Orb (track-following homing wave), Foam Slick hazard, and Sun Shield overdrive.

import { ITEM_TYPES, PHYSICS_CONFIG, RACE_CONFIG } from './config.js';
import { triggerBoost, triggerSpinOut } from './physics.js';
import { projectPointOntoTrack } from './track.js';

export function rollWeightedItem(rank, rng) {
  // Position-weighted comeback probabilities
  if (rank <= 1) {
    return rng.pickWeighted([
      { value: 'FOAM_SLICK', weight: 52 },
      { value: 'TURBO_POD', weight: 28 },
      { value: 'RIPPLE_ORB', weight: 20 },
    ]);
  }
  if (rank <= 3) {
    return rng.pickWeighted([
      { value: 'RIPPLE_ORB', weight: 40 },
      { value: 'TURBO_POD', weight: 36 },
      { value: 'FOAM_SLICK', weight: 16 },
      { value: 'SUN_SHIELD', weight: 8 },
    ]);
  }
  return rng.pickWeighted([
    { value: 'TURBO_POD', weight: 38 },
    { value: 'SUN_SHIELD', weight: 32 },
    { value: 'RIPPLE_ORB', weight: 30 },
  ]);
}

export function checkItemBoxPickups(karts, track, rng, dt, events) {
  for (const box of track.itemBoxes) {
    if (box.respawnTimer > 0) {
      box.respawnTimer = Math.max(0, box.respawnTimer - dt);
      continue;
    }
    for (const kart of karts) {
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 34) {
        box.respawnTimer = RACE_CONFIG.itemBoxRespawnSeconds;
        if (!kart.heldItem) {
          kart.heldItem = rollWeightedItem(kart.rank, rng);
          kart.aiItemDelay = rng.range(0.5, 1.8);
          if (events) {
            events.push({
              type: 'pickup',
              kartId: kart.id,
              item: kart.heldItem,
              x: box.x,
              y: box.y,
              isPlayer: kart.isPlayer,
            });
          }
        }
        break;
      }
    }
  }
}

export function spawnRippleOrb(owner, karts, world) {
  const spec = ITEM_TYPES.RIPPLE_ORB;
  const launchDist = PHYSICS_CONFIG.kartRadius + spec.radius + 8;
  const x = owner.x + Math.cos(owner.heading) * launchDist;
  const y = owner.y + Math.sin(owner.heading) * launchDist;

  // Target the nearest rival just ahead in race rank
  let targetId = null;
  let bestScore = Infinity;
  for (const rival of karts) {
    if (rival.id === owner.id) continue;
    const dist = Math.hypot(rival.x - owner.x, rival.y - owner.y);
    if (dist < 620 && rival.totalScore >= owner.totalScore - 0.05 && dist < bestScore) {
      bestScore = dist;
      targetId = rival.id;
    }
  }

  world.projectiles.push({
    id: `orb-${world.nextEntityId++}`,
    ownerId: owner.id,
    targetId,
    x,
    y,
    angle: owner.heading,
    speed: spec.speed,
    radius: spec.radius,
    life: spec.lifetime,
    pulse: 0,
    bounces: 0,
  });
}

export function spawnFoamSlick(owner, world) {
  const spec = ITEM_TYPES.FOAM_SLICK;
  const dropDist = PHYSICS_CONFIG.kartRadius + spec.radius + 10;
  world.hazards.push({
    id: `foam-${world.nextEntityId++}`,
    ownerId: owner.id,
    x: owner.x - Math.cos(owner.heading) * dropDist,
    y: owner.y - Math.sin(owner.heading) * dropDist,
    radius: spec.radius,
    life: spec.lifetime,
    armTimer: 0.25,
    wobble: 0,
  });
}

export function activateKartItem(kart, karts, world, events) {
  if (!kart.heldItem || kart.spinTimer > 0) return false;
  const itemId = kart.heldItem;
  kart.heldItem = null;

  if (itemId === 'TURBO_POD') {
    const spec = ITEM_TYPES.TURBO_POD;
    triggerBoost(kart, spec.boostSpeed, spec.boostDuration, 'TURBO POD!');
    if (events) {
      events.push({ type: 'boost', kartId: kart.id, x: kart.x, y: kart.y, tier: 3, color: spec.color, label: 'TURBO POD!', isPlayer: kart.isPlayer });
    }
  } else if (itemId === 'RIPPLE_ORB') {
    spawnRippleOrb(kart, karts, world);
    if (events) {
      events.push({ type: 'orb_fire', kartId: kart.id, x: kart.x, y: kart.y, isPlayer: kart.isPlayer });
    }
  } else if (itemId === 'FOAM_SLICK') {
    spawnFoamSlick(kart, world);
    if (events) {
      events.push({ type: 'foam_drop', kartId: kart.id, x: kart.x, y: kart.y, isPlayer: kart.isPlayer });
    }
  } else if (itemId === 'SUN_SHIELD') {
    const spec = ITEM_TYPES.SUN_SHIELD;
    kart.shieldTimer = spec.duration;
    triggerBoost(kart, spec.speedBonus, 0.9, 'SUN SHIELD!');
    if (events) {
      events.push({ type: 'shield', kartId: kart.id, x: kart.x, y: kart.y, isPlayer: kart.isPlayer });
    }
  }
  return true;
}

function wrapAngleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function stepItemsAndHazards(world, karts, track, dt, events) {
  // Step Ripple Orbs
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const orb = world.projectiles[i];
    orb.life -= dt;
    orb.pulse += dt * 10;
    if (orb.life <= 0) {
      world.projectiles.splice(i, 1);
      continue;
    }

    // Gentle homing toward target rival or track centerline
    let desiredAngle = orb.angle;
    const target = orb.targetId ? karts.find((k) => k.id === orb.targetId) : null;
    if (target && Math.hypot(target.x - orb.x, target.y - orb.y) < 520) {
      desiredAngle = Math.atan2(target.y - orb.y, target.x - orb.x);
      orb.angle += wrapAngleDiff(desiredAngle, orb.angle) * Math.min(1, dt * 6.5);
    } else {
      const proj = projectPointOntoTrack(track, orb.x, orb.y);
      const lookIdx = (proj.index + 6) % track.samples.length;
      const aim = track.samples[lookIdx];
      desiredAngle = Math.atan2(aim.y - orb.y, aim.x - orb.x);
      orb.angle += wrapAngleDiff(desiredAngle, orb.angle) * Math.min(1, dt * 3.8);
    }

    orb.x += Math.cos(orb.angle) * orb.speed * dt;
    orb.y += Math.sin(orb.angle) * orb.speed * dt;

    // Check impact against karts
    let hit = false;
    for (const kart of karts) {
      if (kart.id === orb.ownerId && orb.life > ITEM_TYPES.RIPPLE_ORB.lifetime - 0.3) continue;
      if (Math.hypot(kart.x - orb.x, kart.y - orb.y) < PHYSICS_CONFIG.kartRadius + orb.radius) {
        triggerSpinOut(kart, events);
        world.ripples.push({ x: orb.x, y: orb.y, radius: 14, maxRadius: 88, life: 0.42, maxLife: 0.42, color: '#00e5ff' });
        hit = true;
        break;
      }
    }
    if (hit) {
      world.projectiles.splice(i, 1);
    }
  }

  // Step Foam Slicks
  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const slick = world.hazards[i];
    slick.life -= dt;
    slick.wobble += dt * 4;
    if (slick.armTimer > 0) slick.armTimer = Math.max(0, slick.armTimer - dt);
    if (slick.life <= 0) {
      world.hazards.splice(i, 1);
      continue;
    }

    for (const kart of karts) {
      if (kart.id === slick.ownerId && slick.armTimer > 0) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < PHYSICS_CONFIG.kartRadius + slick.radius * 0.72) {
        const spun = triggerSpinOut(kart, events);
        if (spun || kart.shieldTimer > 0) {
          world.ripples.push({ x: slick.x, y: slick.y, radius: 16, maxRadius: 68, life: 0.35, maxLife: 0.35, color: '#20df99' });
          world.hazards.splice(i, 1);
          break;
        }
      }
    }
  }

  // Step shockwave rings
  for (let i = world.ripples.length - 1; i >= 0; i--) {
    const r = world.ripples[i];
    r.life -= dt;
    const t = 1 - r.life / r.maxLife;
    r.radius = 14 + (r.maxRadius - 14) * t;
    if (r.life <= 0) world.ripples.splice(i, 1);
  }
}
