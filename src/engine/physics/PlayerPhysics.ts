import type { World } from '../voxel/World';
import type { BlockRegistry } from '../voxel/BlockRegistry';
import { Block } from '../voxel/VoxelTypes';

/**
 * 体素 AABB 物理（PLAN.md 6 节，常量对齐 MC 手感）：
 * 按轴分离碰撞（y→x→z）+ Bedrock 式自动跳跃（上 1 格台阶自动跳）
 * + 简化水中物理（防孩子下海卡底）。
 */
export interface PlayerState {
  /** 脚底中心坐标 */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  onGround: boolean;
  sneaking: boolean;
  sprinting: boolean;
  autoJumpCd: number;
}

const GRAVITY = 32;
const JUMP_V = 9.0; // 无空气阻力下跳高 ≈1.27 格（盖住 1 格台阶）
const WALK = 4.317;
const SPRINT = 5.612;
const SNEAK_SPEED = 1.295;
const HALF_W = 0.3;
const HEIGHT_STAND = 1.8;
const HEIGHT_SNEAK = 1.5;
const EYE_STAND = 1.62;
const EYE_SNEAK = 1.27;
const EPS = 1e-4;

export function playerHeight(p: PlayerState): number {
  return p.sneaking ? HEIGHT_SNEAK : HEIGHT_STAND;
}

export function eyeHeight(p: PlayerState): number {
  return p.sneaking ? EYE_SNEAK : EYE_STAND;
}

function height(p: PlayerState): number {
  return p.sneaking ? HEIGHT_SNEAK : HEIGHT_STAND;
}

/** AABB 在该位置是否与实心方块重叠（读档恢复位置时校验是否卡进方块） */
export function isBlockedAt(world: World, registry: BlockRegistry, x: number, y: number, z: number, h: number): boolean {
  const x0 = Math.floor(x - HALF_W + EPS);
  const x1 = Math.floor(x + HALF_W - EPS);
  const y0 = Math.floor(y + EPS);
  const y1 = Math.floor(y + h - EPS);
  const z0 = Math.floor(z - HALF_W + EPS);
  const z1 = Math.floor(z + HALF_W - EPS);
  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        if (registry.isSolid(world.get(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

/** 单轴移动 + 碰撞钳制；返回是否被挡 */
function moveAxis(
  world: World,
  registry: BlockRegistry,
  p: PlayerState,
  axis: 'x' | 'y' | 'z',
  delta: number,
): boolean {
  if (delta === 0) return false;
  const h = height(p);
  p[axis] += delta;
  const x0 = Math.floor(p.x - HALF_W + EPS);
  const x1 = Math.floor(p.x + HALF_W - EPS);
  const y0 = Math.floor(p.y + EPS);
  const y1 = Math.floor(p.y + h - EPS);
  const z0 = Math.floor(p.z - HALF_W + EPS);
  const z1 = Math.floor(p.z + HALF_W - EPS);
  let blocked = false;
  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        if (!registry.isSolid(world.get(bx, by, bz))) continue;
        blocked = true;
        if (axis === 'y') {
          if (delta < 0) {
            p.y = by + 1;
          } else {
            p.y = by - h - EPS;
          }
        } else if (axis === 'x') {
          p.x = delta < 0 ? bx + 1 + HALF_W + EPS : bx - HALF_W - EPS;
        } else {
          p.z = delta < 0 ? bz + 1 + HALF_W + EPS : bz - HALF_W - EPS;
        }
      }
    }
  }
  return blocked;
}

function isInWater(world: World, p: PlayerState): boolean {
  return (
    world.get(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z)) === Block.Water ||
    world.get(Math.floor(p.x), Math.floor(p.y + 1.4), Math.floor(p.z)) === Block.Water
  );
}

/** 固定步长物理更新。moveX = 左右(-1..1)，moveZ = 前后(1 前)。 */
export function stepPlayer(
  world: World,
  registry: BlockRegistry,
  p: PlayerState,
  moveX: number,
  moveZ: number,
  jump: boolean,
  dt: number,
): void {
  const inWater = isInWater(world, p);

  // ---- 期望水平速度（瞬时，MC 手感近似）----
  const speed = (p.sneaking ? SNEAK_SPEED : p.sprinting ? SPRINT : WALK) * (inWater ? 0.5 : 1);
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  p.vx = (-sin * moveZ + cos * moveX) * speed;
  p.vz = (-cos * moveZ - sin * moveX) * speed;

  // ---- 垂直速度 ----
  if (inWater) {
    // 缓慢下沉；按跳上浮
    p.vy += (-5 - p.vy) * Math.min(1, dt * 2.5);
    if (jump) p.vy = 3.5;
  } else {
    p.vy -= GRAVITY * dt;
    if (jump && p.onGround) p.vy = JUMP_V;
  }
  if (p.vy < -60) p.vy = -60;

  // ---- 按轴分离移动：y → x → z ----
  p.onGround = false;
  const blockedY = moveAxis(world, registry, p, 'y', p.vy * dt);
  if (blockedY) {
    if (p.vy < 0) p.onGround = true;
    p.vy = 0;
  }

  p.autoJumpCd = Math.max(0, p.autoJumpCd - dt);
  const h = height(p);
  const blockedX = moveAxis(world, registry, p, 'x', p.vx * dt);
  const blockedZ = moveAxis(world, registry, p, 'z', p.vz * dt);

  // Bedrock 式自动跳：水平被挡 + 探测前方障碍恰好 1 格高 + 上方可站立 + 当前头顶可起跳
  if (
    (blockedX || blockedZ) &&
    p.onGround &&
    p.autoJumpCd <= 0 &&
    (moveX !== 0 || moveZ !== 0) &&
    !inWater
  ) {
    const vlen = Math.hypot(p.vx, p.vz);
    if (vlen > 0) {
      const ux = p.vx / vlen;
      const uz = p.vz / vlen;
      const tx = p.x + ux * 0.45;
      const tz = p.z + uz * 0.45;
      const obstacleOneHigh = isBlockedAt(world, registry, tx, p.y + 0.05, tz, 0.9);
      const clearAboveObstacle = !isBlockedAt(world, registry, tx, p.y + 1.05, tz, h);
      const clearHeadHere = !isBlockedAt(world, registry, p.x, p.y + 1.05, p.z, h);
      if (obstacleOneHigh && clearAboveObstacle && clearHeadHere) {
        p.vy = JUMP_V;
        p.onGround = false;
        p.autoJumpCd = 0.45;
      }
    }
  }

  // 出水跳：在水中贴着岸且按跳 → 全额跳跃上岸（水中普通"上浮"只有 ~0.2 格跳高，上不了 1 格岸）
  if (inWater && jump && (blockedX || blockedZ)) {
    p.vy = 8.4;
  }

  // 世界内钳制（防止掉出边界）
  p.x = Math.min(Math.max(p.x, HALF_W + EPS), world.sx - HALF_W - EPS);
  p.z = Math.min(Math.max(p.z, HALF_W + EPS), world.sz - HALF_W - EPS);
  if (p.y < -10) {
    p.y = world.sy; // 掉出世界 → 回到顶部重新落下
    p.vy = 0;
  }
}
