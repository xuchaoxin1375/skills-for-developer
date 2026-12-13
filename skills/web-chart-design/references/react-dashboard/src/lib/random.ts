export type Rng = () => number;

/** Mulberry32：小、快、可复现，适合演示数据。 */
export function mulberry32(seed: number): Rng {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashNumber(...values: number[]): number {
  let hash = 2166136261;
  for (const value of values) {
    const n = Math.floor(value);
    hash ^= n & 0xff;
    hash = Math.imul(hash, 16777619);
    hash ^= (n >>> 8) & 0xff;
    hash = Math.imul(hash, 16777619);
    hash ^= (n >>> 16) & 0xff;
    hash = Math.imul(hash, 16777619);
    hash ^= (n >>> 24) & 0xff;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function randomBetween(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

export function pickWeighted<T>(rng: Rng, entries: Array<{ value: T; weight: number }>): T {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
  if (total <= 0) return entries[0]?.value as T;
  let cursor = rng() * total;
  for (const entry of entries) {
    cursor -= Math.max(0, entry.weight);
    if (cursor <= 0) return entry.value;
  }
  return entries[entries.length - 1]?.value as T;
}

/** 0..1 的确定性噪声，用于历史数据的可控波动。 */
export function deterministicNoise(seed: number): number {
  const rng = mulberry32(seed);
  return rng();
}
