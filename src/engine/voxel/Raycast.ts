import type { World } from './World';
import type { BlockRegistry } from './BlockRegistry';
import { Block } from './VoxelTypes';

export interface RayHit {
  /** 命中方块坐标 */
  x: number;
  y: number;
  z: number;
  /** 命中面法线（起点就在方块内时为 0,0,0） */
  nx: number;
  ny: number;
  nz: number;
  /** 射程内距离 */
  dist: number;
}

/**
 * Amanatides-Woo 体素 DDA（PLAN.md 6 节）。准星射线拾取，射程 ≤5 格。
 * 可选中 = 实心且非水（树叶可挖可选）。
 */
export function raycastVoxel(
  world: World,
  registry: BlockRegistry,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
): RayHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return null;
  dx /= len;
  dy /= len;
  dz /= len;

  const pick = (id: number): boolean =>
    id !== Block.Air && id !== Block.Water && registry.isSolid(id);

  let ix = Math.floor(ox);
  let iy = Math.floor(oy);
  let iz = Math.floor(oz);
  if (pick(world.get(ix, iy, iz))) {
    return { x: ix, y: iy, z: iz, nx: 0, ny: 0, nz: 0, dist: 0 };
  }

  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = dx !== 0 ? ((ix + (dx > 0 ? 1 : 0)) - ox) / dx : Infinity;
  let tMaxY = dy !== 0 ? ((iy + (dy > 0 ? 1 : 0)) - oy) / dy : Infinity;
  let tMaxZ = dz !== 0 ? ((iz + (dz > 0 ? 1 : 0)) - oz) / dz : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;
  // 逐格前进，直到命中或超出射程（最多走 3*maxDist 格即可保证覆盖）
  const maxSteps = Math.ceil(maxDist * 3) + 3;
  for (let i = 0; i < maxSteps; i++) {
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      ix += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      iy += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      iz += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) return null;
    if (pick(world.get(ix, iy, iz))) {
      return { x: ix, y: iy, z: iz, nx, ny, nz, dist: t };
    }
  }
  return null;
}
