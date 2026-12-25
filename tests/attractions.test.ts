import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createAttractions } from '../src/attractions';

const disposals: (() => void)[] = [];
afterEach(() => { disposals.splice(0).forEach(dispose => dispose()); });
function fixture() {
  const scene = new THREE.Scene();
  const attractions = createAttractions(scene);
  disposals.push(attractions.dispose);
  return { scene, attractions };
}

describe('设施动画与真实乘坐坐标', () => {
  it('包含12个始终水平的座舱和8匹木马', () => {
    const { scene, attractions } = fixture();
    attractions.update(21, 0.016);
    let cabins = 0; let horses = 0;
    scene.traverse(object => {
      if (object.name.startsWith('Level gondola')) { cabins++; expect(object.rotation.z).toBeCloseTo(0); }
      if (/^Pearl horse \d+$/.test(object.name)) horses++;
    });
    expect(cabins).toBe(12); expect(horses).toBe(8);
  });
  it('旅人始终位于首个旋转座舱地板上', () => {
    const { scene, attractions } = fixture();
    for (const time of [0, 4, 30, 70, 1000]) {
      attractions.update(time, 0.016); scene.updateMatrixWorld(true);
      const cabin = scene.getObjectByName('Level gondola 1')!;
      const position = cabin.getWorldPosition(new THREE.Vector3());
      const seat = attractions.wheelSeat(time, new THREE.Vector3());
      expect(seat.x).toBeCloseTo(position.x); expect(seat.y).toBeCloseTo(position.y - 2.1); expect(seat.z).toBeCloseTo(position.z + 0.22);
      expect(seat.y).toBeGreaterThanOrEqual(0.9 - 1e-6);
    }
  });
  it('木马乘坐点随旋转及升降保持同一个马鞍位置', () => {
    const { scene, attractions } = fixture();
    for (const time of [0, 15, 52, 1000]) {
      attractions.update(time, 0.016); scene.updateMatrixWorld(true);
      const horse = scene.getObjectByName('Pearl horse 1')!;
      const saddle = horse.localToWorld(new THREE.Vector3(-0.15, 2.545, 0));
      const seat = attractions.carouselSeat(time, new THREE.Vector3());
      expect(seat.distanceTo(saddle)).toBeLessThan(1e-6);
    }
  });
  it('可以重复释放，场景中不会残留设施', () => {
    const { scene, attractions } = fixture();
    attractions.dispose(); attractions.dispose(); attractions.update(3, 0.016);
    expect(scene.children).toHaveLength(0);
  });
});
