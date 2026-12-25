import { describe, expect, it } from 'vitest';
import { constrainPosition, DESTINATIONS, distance, LANTERNS, movement, nearestDestination, nearestLantern, parsePreferences } from '../src/navigation';

describe('相对于镜头的移动', () => {
  it('没有输入时保持原地', () => expect(movement(0, 0, 1, 5)).toEqual({ x: 0, z: 0 }));
  it('镜头默认朝向下向前是负 Z', () => expect(movement(1, 0, 0, 5)).toEqual({ x: 0, z: -5 }));
  it('镜头转动后仍向视野前方移动', () => { const result = movement(1, 0, Math.PI / 2, 5); expect(result.x).toBeCloseTo(-5); expect(result.z).toBeCloseTo(0); });
  it('斜向移动不会比直线更快', () => { const result = movement(1, 1, 0, 5); expect(Math.hypot(result.x, result.z)).toBeCloseTo(5); });
  it('向后和向左方向正确', () => expect(movement(-1, -1, 0, Math.SQRT2)).toEqual({ x: -1, z: 1 }));
});
describe('园区边界与设施碰撞', () => {
  it('允许在入口主路移动', () => expect(constrainPosition({ x: 0, z: 20 })).toEqual({ x: 0, z: 20 }));
  it('限制四个园区边界', () => { expect(constrainPosition({ x: 100, z: 100 })).toEqual({ x: 42, z: 36 }); expect(constrainPosition({ x: -100, z: -100 })).toEqual({ x: -42, z: -35 }); });
  it('从木马内部推出安全边界', () => { const result = constrainPosition({ x: 16.1, z: -5 }); expect(distance(result, { x: 16, z: -5 })).toBeCloseTo(5.4); });
  it('精确位于障碍中心时不产生 NaN', () => { const result = constrainPosition({ x: 16, z: -5 }); expect(result.x).toBeCloseTo(21.4); expect(result.z).toBe(-5); });
  it('地图目的地均处于可站立位置', () => { for (const destination of Object.values(DESTINATIONS)) expect(constrainPosition(destination)).toEqual({ x: destination.x, z: destination.z }); });
});
describe('星光交互与位置识别', () => {
  it('找到身边尚未收集的星光', () => expect(nearestLantern(LANTERNS[0], [])).toBe(0));
  it('不能重复拾取同一个星光', () => expect(nearestLantern(LANTERNS[0], [0])).toBe(-1));
  it('距离不足时不触发交互', () => expect(nearestLantern({ x: 40, z: 30 }, [])).toBe(-1));
  it('交互边界外不触发', () => expect(nearestLantern({ x: LANTERNS[0].x + 2.81, z: LANTERNS[0].z }, [])).toBe(-1));
  it('已收集全部星光时没有剩余目标', () => expect(nearestLantern(LANTERNS[4], [0, 1, 2, 3, 4])).toBe(-1));
  it('位置映射到正确园区', () => { for (const [id, point] of Object.entries(DESTINATIONS)) expect(nearestDestination(point)).toBe(id); });
});
describe('不可信本机偏好的读取', () => {
  it('损坏数据恢复默认', () => { for (const input of [null, undefined, 13, 'invalid']) expect(parsePreferences(input).collected).toEqual([]); });
  it('采纳系统减少动态偏好', () => expect(parsePreferences(null, true).reducedMotion).toBe(true));
  it('校正雨量并拒绝非有限数字', () => { expect(parsePreferences({ rain: 20 }).rain).toBe(1); expect(parsePreferences({ rain: -4 }).rain).toBe(0); expect(parsePreferences({ rain: NaN }).rain).toBe(0.65); });
  it('去除重复、不存在与非法灯光编号', () => expect(parsePreferences({ collected: [0, 0, 4, 6, -1, 2.5, '2', null] }).collected).toEqual([0, 4]));
  it('拒绝非法类型的声音和画质', () => { const result = parsePreferences({ sound: 'yes', quality: 'ultra', reducedMotion: 'false' }); expect(result.sound).toBe(false); expect(result.quality).toBe('high'); expect(result.reducedMotion).toBe(false); });
  it('完整偏好可以原样往返', () => { const input = { rain: 0.2, quality: 'low', sound: true, reducedMotion: true, collected: [1, 3] }; expect(parsePreferences(JSON.parse(JSON.stringify(input)))).toEqual(input); });
});
