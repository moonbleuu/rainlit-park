export interface Point { x: number; z: number }
export type DestinationId = 'entrance' | 'wheel' | 'carousel' | 'garden' | 'bench';
export const DESTINATIONS: Record<DestinationId, Point & { name: string; poem: string; yaw: number }> = {
  entrance: { x: 0, z: 25, name: '初雨广场', poem: '每一场相遇，都从一束微光开始。', yaw: 0 },
  wheel: { x: -17, z: -3, name: '听雨摩天轮', poem: '慢慢升起，听见云朵的心事。', yaw: 0 },
  carousel: { x: 16, z: 3, name: '云朵旋转木马', poem: '转过一圈，童年就近了一点。', yaw: 0 },
  garden: { x: 1, z: -23, name: '星灯花园', poem: '原来，微小的光也可以照亮远方。', yaw: 0 },
  bench: { x: -9, z: 17, name: '静谧长椅', poem: '什么也不做，就坐着听一会儿雨。', yaw: 0 },
};
export const LANTERNS: Point[] = [
  { x: 1.6, z: 19 }, { x: -10, z: 5 }, { x: 10, z: 5 }, { x: -23, z: -6 }, { x: 1, z: -27 },
];
const COLLIDERS = [
  { x: 16, z: -5, radius: 5.4 },
  { x: 8, z: 17, radius: 2.8 },
  { x: -9, z: 14, radius: 1.6 },
];
export function distance(a: Point, b: Point): number { return Math.hypot(a.x - b.x, a.z - b.z); }
export function movement(forward: number, strafe: number, yaw: number, speed: number): Point {
  const magnitude = Math.hypot(forward, strafe);
  if (!magnitude) return { x: 0, z: 0 };
  const normalized = speed / Math.max(1, magnitude);
  return {
    x: (strafe * Math.cos(yaw) - forward * Math.sin(yaw)) * normalized,
    z: (-forward * Math.cos(yaw) - strafe * Math.sin(yaw)) * normalized,
  };
}
export function constrainPosition(point: Point): Point {
  let { x, z } = point;
  x = Math.max(-42, Math.min(42, x));
  z = Math.max(-35, Math.min(36, z));
  for (const obstacle of COLLIDERS) {
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;
    const d = Math.hypot(dx, dz);
    if (d < obstacle.radius) {
      x = obstacle.x + (d === 0 ? obstacle.radius : dx / d * obstacle.radius);
      z = obstacle.z + (d === 0 ? 0 : dz / d * obstacle.radius);
    }
  }
  return { x, z };
}
export function nearestDestination(point: Point): DestinationId {
  let nearest: DestinationId = 'entrance';
  let best = Infinity;
  for (const id of Object.keys(DESTINATIONS) as DestinationId[]) {
    const d = distance(point, DESTINATIONS[id]);
    if (d < best) { best = d; nearest = id; }
  }
  return nearest;
}
export function nearestLantern(point: Point, collected: readonly number[]): number {
  return LANTERNS.findIndex((light, index) => !collected.includes(index) && distance(point, light) < 2.8);
}
export interface Preferences { rain: number; quality: 'high' | 'low'; sound: boolean; reducedMotion: boolean; collected: number[] }
export function parsePreferences(value: unknown, reducedMotion = false): Preferences {
  const defaults: Preferences = { rain: 0.65, quality: 'high', sound: false, reducedMotion, collected: [] };
  if (typeof value !== 'object' || value === null) return defaults;
  const input = value as Record<string, unknown>;
  return {
    rain: typeof input.rain === 'number' && Number.isFinite(input.rain) ? Math.max(0, Math.min(1, input.rain)) : defaults.rain,
    quality: input.quality === 'low' ? 'low' : 'high',
    sound: typeof input.sound === 'boolean' ? input.sound : false,
    reducedMotion: typeof input.reducedMotion === 'boolean' ? input.reducedMotion : reducedMotion,
    collected: Array.isArray(input.collected) ? [...new Set(input.collected.filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < LANTERNS.length))] : [],
  };
}
