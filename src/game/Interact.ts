import type { World } from '../engine/voxel/World';
import type { BlockRegistry } from '../engine/voxel/BlockRegistry';
import { raycastVoxel, type RayHit } from '../engine/voxel/Raycast';
import { Block } from '../engine/voxel/VoxelTypes';
import { playerHeight, type PlayerState } from '../engine/physics/PlayerPhysics';
import type { BlockHighlight } from '../engine/render/BlockHighlight';

/**
 * 挖掘/放置交互（PLAN.md 阶段 2）：
 * - 长按挖掘：进度 = dt / hardness；目标变了重置；完成 → 方块消失（掉落物阶段 3+）
 * - 点按放置：命中面外移一格；不可与玩家 AABB 相交；可替换空气和水
 */
const REACH = 5;

/** 音效接口（Sfx 的子集，方便测试时传 null） */
export interface InteractSfx {
  playGroup(kind: 'hit' | 'break' | 'place' | 'step', group: string): void;
}

export class Interact {
  digProgress = 0;
  private digTarget: { x: number; y: number; z: number } | null = null;
  private hitTimer = 0;
  lastHit: RayHit | null = null;

  constructor(
    private readonly world: World,
    private readonly registry: BlockRegistry,
    private readonly player: PlayerState,
    private readonly highlight: BlockHighlight,
  ) {}

  /** 音效在"点击开始"后才可用，届时注入 */
  setSfx(sfx: InteractSfx | null): void {
    this.sfx = sfx ?? undefined;
  }
  private sfx?: InteractSfx;

  /** 每帧调用；lookX/lookZ 为视线方向（已归一化由 raycast 内处理） */
  update(
    digHeld: boolean,
    placePressed: boolean,
    selectedBlock: number,
    setDigProgress: (p: number) => void,
  ): void {
    const ex = this.player.x;
    const ey = this.player.y + (this.player.sneaking ? 1.27 : 1.62);
    const ez = this.player.z;
    const yaw = this.player.yaw;
    const pitch = this.player.pitch;
    const dx = -Math.sin(yaw) * Math.cos(pitch);
    const dy = Math.sin(pitch);
    const dz = -Math.cos(yaw) * Math.cos(pitch);

    const hit = raycastVoxel(this.world, this.registry, ex, ey, ez, dx, dy, dz, REACH);
    this.lastHit = hit;
    this.highlight.update(hit);

    // ---- 挖掘 ----
    if (digHeld && hit && hit.dist > 0) {
      const def = this.registry.get(this.world.get(hit.x, hit.y, hit.z));
      const hardness = def?.hardness ?? -1;
      if (hardness >= 0 && def) {
        const t = this.digTarget;
        if (!t || t.x !== hit.x || t.y !== hit.y || t.z !== hit.z) {
          this.digTarget = { x: hit.x, y: hit.y, z: hit.z };
          this.digProgress = 0;
          this.hitTimer = 0;
        }
        this.digProgress += 1 / hardness / 60; // 近似：以 60fps 帧步进
        // 挖掘中每 0.25s 一次敲击声
        this.hitTimer += 1 / 60;
        if (this.hitTimer >= 0.25) {
          this.hitTimer = 0;
          this.sfx?.playGroup('hit', def.sound);
        }
        if (this.digProgress >= 1) {
          this.world.set(hit.x, hit.y, hit.z, Block.Air);
          this.sfx?.playGroup('break', def.sound);
          this.digProgress = 0;
          this.digTarget = null;
        }
        setDigProgress(Math.min(1, this.digProgress));
      } else {
        this.digProgress = 0;
        setDigProgress(0);
      }
    } else {
      this.digProgress = 0;
      this.digTarget = null;
      setDigProgress(0);
    }

    // ---- 放置 ----
    if (placePressed && hit && (hit.nx !== 0 || hit.ny !== 0 || hit.nz !== 0)) {
      const px = hit.x + hit.nx;
      const py = hit.y + hit.ny;
      const pz = hit.z + hit.nz;
      const cur = this.world.get(px, py, pz);
      if ((cur === Block.Air || cur === Block.Water) && this.world.contains(px, py, pz)) {
        if (!this.intersectsPlayer(px, py, pz)) {
          this.world.set(px, py, pz, selectedBlock);
          const def = this.registry.get(selectedBlock);
          if (def) this.sfx?.playGroup('place', def.sound);
        }
      }
    }
  }

  /** 放置的方块不能和玩家 AABB 相交 */
  private intersectsPlayer(bx: number, by: number, bz: number): boolean {
    const p = this.player;
    const h = playerHeight(p);
    return (
      bx + 1 > p.x - 0.3 &&
      bx < p.x + 0.3 &&
      bz + 1 > p.z - 0.3 &&
      bz < p.z + 0.3 &&
      by + 1 > p.y &&
      by < p.y + h
    );
  }
}
