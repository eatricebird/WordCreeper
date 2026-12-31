import { describe, it, expect } from 'vitest';
import { World } from '../src/engine/voxel/World';
import { Block } from '../src/engine/voxel/VoxelTypes';
import { stepPlayer } from '../src/engine/physics/PlayerPhysics';
import { makeRegistry, makePlayer } from './helpers';

const DT = 1 / 60;

/** 平地世界：y<10 全石头，其余空气 */
function flatWorld(): World {
  const w = new World(16, 32, 16);
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 10; y++) w.set(x, y, z, Block.Stone);
    }
  }
  return w;
}

describe('PlayerPhysics 重力与落地', () => {
  it('从空中落下并站到地面', () => {
    const w = flatWorld();
    const r = makeRegistry();
    const p = makePlayer(8.5, 14, 8.5); // 地面在 y=10（顶面）
    for (let i = 0; i < 120; i++) stepPlayer(w, r, p, 0, 0, false, DT);
    expect(p.onGround).toBe(true);
    expect(p.y).toBeCloseTo(10, 2);
  });

  it('单次跳跃高度 ≈1.1–1.4 格', () => {
    const w = flatWorld();
    const r = makeRegistry();
    const p = makePlayer(8.5, 10, 8.5);
    p.onGround = true;
    let maxY = p.y;
    for (let i = 0; i < 60; i++) {
      stepPlayer(w, r, p, 0, 0, i === 0, DT); // 只按一帧跳
      maxY = Math.max(maxY, p.y);
    }
    const jumpHeight = maxY - 10;
    expect(jumpHeight).toBeGreaterThan(1.0);
    expect(jumpHeight).toBeLessThan(1.45);
  });
});

describe('PlayerPhysics 碰撞', () => {
  it('2 格高的墙不可穿越（头顶无空间 → 不自动跳）', () => {
    const w = flatWorld();
    const r = makeRegistry();
    // x=10 处立 2 格高墙（y=10,11）
    for (let z = 0; z < 16; z++) {
      w.set(10, 10, z, Block.Stone);
      w.set(10, 11, z, Block.Stone);
    }
    const p = makePlayer(8.5, 10, 8.5);
    p.yaw = 0; // 朝 -Z... 朝 -X 需要 yaw=-π/2？直接用 yaw 使前方 = +X：
    p.yaw = -Math.PI / 2; // forward = (-sin, -cos) → (1, 0) = +X
    for (let i = 0; i < 180; i++) stepPlayer(w, r, p, 0, 1, false, DT);
    expect(p.x).toBeLessThan(9.71); // 被墙挡在 x<10-0.3
    expect(p.y).toBeCloseTo(10, 2); // 没跳起来
  });

  it('1 格台阶自动跳上去', () => {
    const w = flatWorld();
    const r = makeRegistry();
    // x=10 一格台阶（y=10）
    for (let z = 0; z < 16; z++) w.set(10, 10, z, Block.Stone);
    const p = makePlayer(8.5, 10, 8.5);
    p.yaw = -Math.PI / 2;
    let reachedTop = false;
    for (let i = 0; i < 240; i++) {
      stepPlayer(w, r, p, 0, 1, false, DT);
      if (p.y >= 11 && p.x > 10) reachedTop = true;
    }
    expect(reachedTop).toBe(true);
  });

  it('不穿墙：各步长结果一致（1/60×2 vs 1/120×4 落点接近）', () => {
    const run = (dt: number, steps: number) => {
      const w = flatWorld();
      const r = makeRegistry();
      const p = makePlayer(8.5, 13, 8.5);
      for (let i = 0; i < steps; i++) stepPlayer(w, r, p, 0, 0, false, dt);
      return p.y;
    };
    const a = run(DT, 120); // 2 秒
    const b = run(DT / 2, 240);
    expect(Math.abs(a - b)).toBeLessThan(0.05);
    expect(a).toBeCloseTo(10, 1);
  });

  it('水中贴岸按跳能上岸（出水跳）', () => {
    const w = new World(16, 32, 16);
    const r = makeRegistry();
    // 地形：y0..9 全石头（地面顶 y=10）；x≥9 是岸（y=10 也是石头，顶面 y=11）；x≤8 是 2 格深水
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 10; y++) w.set(x, y, z, Block.Stone);
        if (x >= 9) w.set(x, 10, z, Block.Stone);
        else {
          w.set(x, 10, z, Block.Water);
          w.set(x, 11, z, Block.Water);
        }
      }
    }
    const p = makePlayer(7.5, 10.4, 8.5); // 浮在水中
    p.yaw = -Math.PI / 2; // 前方 = +X（朝岸）
    let onShore = false;
    for (let i = 0; i < 300; i++) {
      stepPlayer(w, r, p, 0, 1, true, DT); // 全程按跳+前进
      if (p.y >= 11 && p.x > 9.3) onShore = true;
    }
    expect(onShore).toBe(true);
  });
});
