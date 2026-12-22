// Deterministic Mulberry32 PRNG so races and browser screenshots are 100% reproducible.

export function createSeededRng(seedInput = 1) {
  let state = (Number(seedInput) >>> 0) || 1;

  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + nextFloat() * (max - min);
  }

  function pickWeighted(entries) {
    let total = 0;
    for (const item of entries) total += item.weight;
    let roll = nextFloat() * total;
    for (const item of entries) {
      roll -= item.weight;
      if (roll <= 0) return item.value;
    }
    return entries[entries.length - 1].value;
  }

  return { nextFloat, range, pickWeighted };
}
