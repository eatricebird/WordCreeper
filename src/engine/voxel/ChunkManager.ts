import * as THREE from 'three';
import type { World } from './World';
import type { BlockRegistry } from './BlockRegistry';
import type { AtlasJson } from './Atlas';
import { Block } from './VoxelTypes';
import { buildCell, buildWorldWater } from './ChunkMesher';

/**
 * 管理所有 cell mesh：启动时全量构建；blockChanged 时只重建受影响 cell
 * （自身 + 边界邻居）。每 cell 最多 3 个 mesh（不透明/镂空/水），共享材质，
 * three 自带视锥剔除（cell 几何已算 boundingSphere）。
 */
export class ChunkManager {
  readonly group = new THREE.Group();
  private materials!: {
    opaque: THREE.MeshBasicMaterial;
    cutout: THREE.MeshBasicMaterial;
    water: THREE.MeshBasicMaterial;
  };
  /** key = cx + cz*CX + cy*CX*CZ */
  private readonly meshes = new Map<number, THREE.Mesh[]>();
  /** 全世界水面合并 mesh（null = 无水） */
  private waterMesh: THREE.Mesh | null = null;
  private readonly cell = 16;
  private readonly CX: number;
  private readonly CY: number;
  private readonly CZ: number;

  constructor(
    private readonly world: World,
    private readonly registry: BlockRegistry,
    private readonly atlas: AtlasJson,
  ) {
    this.CX = Math.ceil(world.sx / this.cell);
    this.CY = Math.ceil(world.sy / this.cell);
    this.CZ = Math.ceil(world.sz / this.cell);
  }

  /** 由 loadAtlas 的 texture 构建材质并全量构建世界 */
  build(texture: THREE.Texture): void {
    // 重复 build（新游戏原地重建）会整体换材质，先释放上一组，避免每次漏 3 个材质
    if (this.materials) {
      this.materials.opaque.dispose();
      this.materials.cutout.dispose();
      this.materials.water.dispose();
    }
    this.materials = {
      opaque: new THREE.MeshBasicMaterial({ map: texture, vertexColors: true }),
      cutout: new THREE.MeshBasicMaterial({
        map: texture,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      }),
      water: new THREE.MeshBasicMaterial({
        map: texture,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };

    for (let cy = 0; cy < this.CY; cy++) {
      for (let cz = 0; cz < this.CZ; cz++) {
        for (let cx = 0; cx < this.CX; cx++) {
          this.rebuildCell(cx, cy, cz);
        }
      }
    }
    this.rebuildWater();
    this.world.onBlockChanged = (x, y, z) => this.onBlockChanged(x, y, z);
  }

  private rebuildWater(): void {
    if (this.waterMesh) {
      this.group.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      this.waterMesh = null;
    }
    const geo = buildWorldWater(this.world, this.registry, this.atlas, this.cell);
    if (geo) {
      this.waterMesh = new THREE.Mesh(geo, this.materials.water);
      this.waterMesh.renderOrder = 2;
      this.group.add(this.waterMesh);
    }
  }

  private key(cx: number, cy: number, cz: number): number {
    return cx + cz * this.CX + cy * this.CX * this.CZ;
  }

  private rebuildCell(cx: number, cy: number, cz: number): void {
    const key = this.key(cx, cy, cz);
    const old = this.meshes.get(key);
    if (old) {
      for (const m of old) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }

    const geos = buildCell(this.world, this.registry, this.atlas, cx, cy, cz, this.cell, {
      skipWater: true,
    });
    const list: THREE.Mesh[] = [];
    const add = (geo: THREE.BufferGeometry | null, mat: THREE.MeshBasicMaterial, order: number) => {
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = order;
      this.group.add(mesh);
      list.push(mesh);
    };
    add(geos.opaque, this.materials.opaque, 0);
    add(geos.cutout, this.materials.cutout, 1);
    this.meshes.set(key, list);
  }

  /** 方块变了 → 重建所在 cell；位于 cell 边界时连带重建对应邻居 */
  private onBlockChanged(x: number, y: number, z: number): void {
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    const cz = Math.floor(z / this.cell);
    const rebuild = (a: number, b: number, c: number) => {
      if (a < 0 || b < 0 || c < 0 || a >= this.CX || b >= this.CY || c >= this.CZ) return;
      this.rebuildCell(a, b, c);
    };
    rebuild(cx, cy, cz);
    // 变更方块本身或任一面邻居是水 → 重建全世界水面（水面合并 mesh）
    const touchesWater =
      this.world.get(x, y, z) === Block.Water ||
      this.world.get(x + 1, y, z) === Block.Water ||
      this.world.get(x - 1, y, z) === Block.Water ||
      this.world.get(x, y + 1, z) === Block.Water ||
      this.world.get(x, y - 1, z) === Block.Water ||
      this.world.get(x, y, z + 1) === Block.Water ||
      this.world.get(x, y, z - 1) === Block.Water;
    if (touchesWater) this.rebuildWater();
    const lx = x - cx * this.cell;
    const ly = y - cy * this.cell;
    const lz = z - cz * this.cell;
    if (lx === 0) rebuild(cx - 1, cy, cz);
    if (lx === this.cell - 1) rebuild(cx + 1, cy, cz);
    if (ly === 0) rebuild(cx, cy - 1, cz);
    if (ly === this.cell - 1) rebuild(cx, cy + 1, cz);
    if (lz === 0) rebuild(cx, cy, cz - 1);
    if (lz === this.cell - 1) rebuild(cx, cy, cz + 1);
  }
}
