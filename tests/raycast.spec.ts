import { describe, it, expect } from 'vitest';
import { World } from '../src/engine/voxel/World';
import { Block } from '../src/engine/voxel/VoxelTypes';
import { raycastVoxel } from '../src/engine/voxel/Raycast';
import { makeRegistry } from './helpers';

const r = makeRegistry();

function floorWorld(): World {
  const w = new World(16, 32, 16);
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) w.set(x, 10, z, Block.Stone);
  }
  return w;
}

describe('Raycast 体素 DDA', () => {
  it('垂直向下命中地面，法线朝上', () => {
    const w = floorWorld();
    const hit = raycastVoxel(w, r, 8.5, 20, 8.5, 0, -1, 0, 30);
    expect(hit).not.toBeNull();
    expect(hit!.x).toBe(8);
    expect(hit!.y).toBe(10);
    expect(hit!.z).toBe(8);
    expect(hit!.nx).toBe(0);
    expect(hit!.ny).toBe(1);
    expect(hit!.nz).toBe(0);
    expect(hit!.dist).toBeCloseTo(20 - 11, 5); // 眼到方块上表面
  });

  it('超出射程返回 null', () => {
    const w = floorWorld();
    const hit = raycastVoxel(w, r, 8.5, 20, 8.5, 0, -1, 0, 5);
    expect(hit).toBeNull();
  });

  it('斜向命中第一个跨越轴的面', () => {
    const w = floorWorld();
    // dir (2,-1,0) 归一化：先跨 x=1.0 边界（不命中），再落到 y=10 面
    const len = Math.hypot(2, -1, 0);
    const hit = raycastVoxel(w, r, 0.5, 11.5, 0.5, 2 / len, -1 / len, 0, 30);
    expect(hit).not.toBeNull();
    expect(hit!.y).toBe(10);
    expect(hit!.ny).toBe(1);
  });

  it('起点在实心方块内 → 返回该方块，法线为 0', () => {
    const w = floorWorld();
    const hit = raycastVoxel(w, r, 8.5, 10.5, 8.5, 0, -1, 0, 30);
    expect(hit).not.toBeNull();
    expect(hit!.x).toBe(8);
    expect(hit!.y).toBe(10);
    expect(hit!.nx).toBe(0);
    expect(hit!.ny).toBe(0);
    expect(hit!.nz).toBe(0);
  });

  it('水不可选中，射线穿过水面打到水底', () => {
    const w = floorWorld();
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) w.set(x, 11, z, Block.Water);
    }
    const hit = raycastVoxel(w, r, 8.5, 20, 8.5, 0, -1, 0, 30);
    expect(hit).not.toBeNull();
    expect(hit!.y).toBe(10); // 穿过 y=11 的水
  });

  it('射程截断边界：恰好到达命中面', () => {
    const w = floorWorld();
    // 眼高 20 → 地面 11 距离 9 > 9.0？ 用 9.0 恰好贴面（t=9 命中）
    const hit = raycastVoxel(w, r, 8.5, 20, 8.5, 0, -1, 0, 9.0);
    expect(hit).not.toBeNull();
    const miss = raycastVoxel(w, r, 8.5, 20, 8.5, 0, -1, 0, 8.99);
    expect(miss).toBeNull();
  });
});
