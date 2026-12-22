// Item system for Coral Bay Kart Rush:
// 4 original items (NITRO, DOUBLE, MISSILE, OIL), exact position-weighted odds table,
// 5-box rows at s = 140, 310, 560, 820, homing missile with 60 m lock reticle, oil slicks.

import { ITEM_ODDS_BY_BAND, ITEM_TYPES, PHYSICS_CONFIG, TRACK_CONFIG } from './config.js';
import { triggerBoost, triggerSpinOut } from './physics.js';
import { signedLoopDelta, wrapS } from './track.js';

export function rollWeightedItem(rank, rng) {
  let table = ITEM_ODDS_BY_BAND.mid;
  if (rank <= 2) table = ITEM_ODDS_BY_BAND.front;
  else if (rank >= 6) table = ITEM_ODDS_BY_BAND.back;

  const pickedId = rng.pickWeighted(table);
  if (pickedId === 'DOUBLE') {
    return { id: 'NITRO', count: 2, fromDouble: true };
  }
  return { id: pickedId, count: ITEM_TYPES[pickedId].charges, fromDouble: false };
}

export function checkItemBoxPickups(karts, track, rng, dt, events, forcedPickupMap = null) {
  for (const box of track.itemBoxes) {
    if (box.respawnTimer > 0) {
      box.respawnTimer = Math.max(0, box.respawnTimer - dt);
      continue;
    }
    for (const kart of karts) {
      const ds = Math.abs(signedLoopDelta(track, kart.s, box.s));
      if (ds <= 2.8 && Math.abs(kart.x - box.x) <= 1.75) {
        box.respawnTimer = TRACK_CONFIG.itemBoxRespawnSeconds;
        if (!kart.heldItem) {
          let rolled = null;
          if (kart.isPlayer && forcedPickupMap) {
            const key = `${kart.lap}:${box.s}`;
            if (forcedPickupMap[key]) {
              rolled = { ...forcedPickupMap[key] };
            }
          }
          kart.heldItem = rolled || rollWeightedItem(kart.rank, rng);
          kart.aiItemCooldown = rng.range(0.6, 1.8);
          if (events) {
            events.push({ type: 'pickup', kartId: kart.id, item: kart.heldItem, isPlayer: kart.isPlayer });
          }
        }
        break;
      }
    }
  }
}

export function findMissileLockTarget(kart, karts, track) {
  if (!kart.heldItem || kart.heldItem.id !== 'MISSILE') return null;
  let best = null;
  let bestAhead = ITEM_TYPES.MISSILE.lockRangeM + 0.1;
  for (const rival of karts) {
    if (rival.id === kart.id) continue;
    const ahead = signedLoopDelta(track, kart.s, rival.s);
    if (ahead > 2.5 && ahead <= ITEM_TYPES.MISSILE.lockRangeM && ahead < bestAhead) {
      bestAhead = ahead;
      best = rival;
    }
  }
  return best;
}

export function activateKartItem(kart, karts, track, world, events) {
  if (!kart.heldItem || kart.spinTimer > 0) return false;
  const itemId = kart.heldItem.id;
  kart.heldItem.count -= 1;
  kart.itemsUsed += 1;
  if (kart.heldItem.count <= 0) {
    kart.heldItem = null;
  }

  if (itemId === 'NITRO') {
    const spec = ITEM_TYPES.NITRO;
    triggerBoost(kart, spec.bonusMs, spec.duration, spec.duration);
    if (events) {
      events.push({ type: 'boost', kartId: kart.id, level: 2, label: 'NITRO BOOST!', isPlayer: kart.isPlayer });
    }
  } else if (itemId === 'MISSILE') {
    const spec = ITEM_TYPES.MISSILE;
    let targetId = null;
    let bestAhead = 120;
    for (const rival of karts) {
      if (rival.id === kart.id) continue;
      const ahead = signedLoopDelta(track, kart.s, rival.s);
      if (ahead > 2.5 && ahead < bestAhead) {
        bestAhead = ahead;
        targetId = rival.id;
      }
    }
    world.projectiles.push({
      id: `missile-${world.nextEntityId++}`,
      ownerId: kart.id,
      targetId,
      s: wrapS(track, kart.s + 3.2),
      x: kart.x,
      speed: spec.speedMs,
      life: spec.lifeSeconds,
      pulse: 0,
    });
    if (events) {
      events.push({ type: 'missile_fire', kartId: kart.id, isPlayer: kart.isPlayer });
    }
  } else if (itemId === 'OIL') {
    const spec = ITEM_TYPES.OIL;
    world.hazards.push({
      id: `oil-${world.nextEntityId++}`,
      ownerId: kart.id,
      s: wrapS(track, kart.s - spec.dropBehindM),
      x: kart.x,
      radius: spec.radiusM,
      life: spec.lifeSeconds,
      armTimer: 0.25,
    });
    if (events) {
      events.push({ type: 'oil_drop', kartId: kart.id, isPlayer: kart.isPlayer });
    }
  }
  return true;
}

export function stepItemsAndHazards(world, karts, track, dt, events) {
  // Update lock-on reticles (only shown when holding MISSILE and rival within 60 m ahead)
  for (const kart of karts) {
    const locked = findMissileLockTarget(kart, karts, track);
    kart.lockTargetId = locked ? locked.id : null;
  }

  // Step homing Missiles (58 m/s)
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const m = world.projectiles[i];
    m.life -= dt;
    m.pulse += dt * 12;
    if (m.life <= 0) {
      world.projectiles.splice(i, 1);
      continue;
    }

    const target = m.targetId ? karts.find((k) => k.id === m.targetId) : null;
    if (target) {
      m.x += (target.x - m.x) * Math.min(1, dt * 6.5);
    } else {
      m.x *= Math.max(0, 1 - dt * 2);
    }
    m.s = wrapS(track, m.s + m.speed * dt);

    let hit = false;
    for (const kart of karts) {
      if (kart.id === m.ownerId && m.life > ITEM_TYPES.MISSILE.lifeSeconds - 0.25) continue;
      const ds = Math.abs(signedLoopDelta(track, m.s, kart.s));
      if (ds <= 2.4 && Math.abs(m.x - kart.x) <= 1.85) {
        triggerSpinOut(kart, PHYSICS_CONFIG.missileSpinDuration, events);
        world.ripples.push({ s: m.s, x: m.x, life: 0.45, maxLife: 0.45, color: '#FF3355' });
        hit = true;
        break;
      }
    }
    if (hit) world.projectiles.splice(i, 1);
  }

  // Step Oil Slicks
  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const oil = world.hazards[i];
    oil.life -= dt;
    if (oil.armTimer > 0) oil.armTimer = Math.max(0, oil.armTimer - dt);
    if (oil.life <= 0) {
      world.hazards.splice(i, 1);
      continue;
    }

    for (const kart of karts) {
      if (kart.id === oil.ownerId && oil.armTimer > 0) continue;
      const ds = Math.abs(signedLoopDelta(track, oil.s, kart.s));
      if (ds <= 1.9 && Math.abs(oil.x - kart.x) <= oil.radius) {
        const spun = triggerSpinOut(kart, PHYSICS_CONFIG.oilSpinDuration, events);
        if (spun) {
          world.ripples.push({ s: oil.s, x: oil.x, life: 0.35, maxLife: 0.35, color: '#6D28D9' });
          world.hazards.splice(i, 1);
          break;
        }
      }
    }
  }

  // Step impact shockwaves
  for (let i = world.ripples.length - 1; i >= 0; i--) {
    world.ripples[i].life -= dt;
    if (world.ripples[i].life <= 0) world.ripples.splice(i, 1);
  }
}
