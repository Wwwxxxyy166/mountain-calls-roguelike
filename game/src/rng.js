// rng.js — seeded randomness for When the Mountain Calls.
// Every run is one seed: the same seed always builds the same nine-region
// pass, the same quest, the same clue and the same gear placement, so a
// death is a lesson you can replay (press R) rather than bad luck.

/** Hash any seed text ("7", "first-snow") into a 32-bit integer. */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // One avalanche round so neighbouring seeds ("7", "8") diverge at once.
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

/** A small deterministic generator (mulberry32) with game-friendly helpers. */
export class Rng {
  constructor(seedText) {
    this.state = hashSeed(seedText) || 1;
  }
  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Integer in [lo, hi], both ends included. */
  int(lo, hi) {
    if (hi < lo) [lo, hi] = [hi, lo];
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  /** A child generator for a named sub-stream (storm, play, …). */
  fork(label) {
    return new Rng(`${this.state}:${label}`);
  }
  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }
  /** One element of a non-empty array. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
  /** A shuffled copy; the input is left alone. */
  shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}
