import { createNoise2D } from 'simplex-noise';
import type { World } from '../engine/voxel/World';
import { Block } from '../engine/voxel/VoxelTypes';

/** 确定性 PRNG（mulberry32），保证同 seed 同世界 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEA_LEVEL = 14;

/** simplex 高度图 + 径向衰减成岛；草/沙/土/石/基岩分层；水；橡树；矿脉 */
export function generateIsland(world: World, seed = 1): void {
  const rand = mulberry32(seed);
  const noise = createNoise2D(rand);
  const cx = world.sx / 2;
  const cz = world.sz / 2;
  const R = world.sx / 2;

  // ---- 高度图 ----
  const heights = new Int16Array(world.sx * world.sz);
  for (let z = 0; z < world.sz; z++) {
    for (let x = 0; x < world.sx; x++) {
      const nx = x / 48;
      const nz = z / 48;
      let h =
        16 +
        noise(nx, nz) * 6 +
        noise(nx * 2.7, nz * 2.7) * 2.5 +
        noise(nx * 6.1, nz * 6.1) * 0.9;
      // 径向衰减：边缘沉入水下
      const d = Math.hypot(x - cx, z - cz) / R;
      const f = smoothstep(0.55, 1.0, d);
      h = h * (1 - f) + 6 * f;
      heights[x + z * world.sx] = Math.max(1, Math.min(world.sy - 12, Math.round(h)));
    }
  }

  // ---- 分层填充 + 水 ----
  for (let z = 0; z < world.sz; z++) {
    for (let x = 0; x < world.sx; x++) {
      const h = heights[x + z * world.sx];
      const beach = h <= SEA_LEVEL + 1; // 水边一圈沙
      for (let y = 0; y <= h; y++) {
        let b: number;
        if (y === 0) b = Block.Bedrock;
        else if (y === h) b = beach ? Block.Sand : Block.Grass;
        else if (y >= h - 2) b = beach ? Block.Sand : Block.Dirt;
        else b = Block.Stone;
        world.set(x, y, z, b);
      }
      for (let y = h + 1; y <= SEA_LEVEL; y++) {
        world.set(x, y, z, Block.Water);
      }
    }
  }

  // ---- 矿脉（石层内，越深越稀有）----
  for (let z = 1; z < world.sz - 1; z++) {
    for (let x = 1; x < world.sx - 1; x++) {
      const h = heights[x + z * world.sx];
      for (let y = 2; y < h - 3; y++) {
        if (world.get(x, y, z) !== Block.Stone) continue;
        const roll = rand();
        let ore = 0;
        if (y < 10 && roll < 0.0022) ore = Block.DiamondOre;
        else if (y < 24 && roll < 0.005) ore = Block.IronOre;
        else if (roll < 0.012) ore = Block.CoalOre;
        if (ore) {
          world.set(x, y, z, ore);
          if (rand() < 0.6) {
            // 简单矿脉：向相邻一格延伸
            const dx = rand() < 0.5 ? 1 : -1;
            const dy = rand() < 0.3 ? 1 : 0;
            const dz = rand() < 0.5 ? 1 : -1;
            if (world.get(x + dx, y + dy, z + dz) === Block.Stone) {
              world.set(x + dx, y + dy, z + dz, ore);
            }
          }
        }
      }
    }
  }

  // ---- 橡树（草地、彼此间隔 ≥4、不在水边）----
  const placed: [number, number][] = [];
  for (let z = 3; z < world.sz - 3; z++) {
    for (let x = 3; x < world.sx - 3; x++) {
      if (rand() >= 0.01) continue;
      const h = heights[x + z * world.sx];
      if (h <= SEA_LEVEL + 1) continue; // 沙滩不长树
      if (world.get(x, h, z) !== Block.Grass) continue;
      if (Math.hypot(x - cx, z - cz) / R > 0.82) continue;
      if (placed.some(([px, pz]) => Math.abs(px - x) < 4 && Math.abs(pz - z) < 4)) continue;

      const trunk = 4 + Math.floor(rand() * 2);
      for (let dy = 1; dy <= trunk; dy++) world.set(x, h + dy, z, Block.OakLog);
      // 树冠：两层 5×5（削角）+ 顶上十字
      for (let dy = trunk - 1; dy <= trunk; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && rand() < 0.6) continue;
            setIfAir(world, x + dx, h + dy, z + dz, Block.OakLeaves);
          }
        }
      }
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dz) === 2 && rand() < 0.7) continue;
          setIfAir(world, x + dx, h + trunk + 1, z + dz, Block.OakLeaves);
        }
      }
      placed.push([x, z]);
    }
  }
}

function setIfAir(world: World, x: number, y: number, z: number, b: number): void {
  if (world.get(x, y, z) === Block.Air) world.set(x, y, z, b);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
