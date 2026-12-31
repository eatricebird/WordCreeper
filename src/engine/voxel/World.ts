/**
 * 固定尺寸体素世界。Uint8Array 存储，index = x + z*sx + y*sx*sz。
 * 越界读返回 Air（0）→ 世界边界自然生成"墙面"，且面剔除逻辑不需要边界特判。
 */
export class World {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly data: Uint8Array;
  /** 方块变更回调（ChunkManager 订阅以重建区块） */
  onBlockChanged?: (x: number, y: number, z: number) => void;

  constructor(sx = 128, sy = 64, sz = 128) {
    this.sx = sx;
    this.sy = sy;
    this.sz = sz;
    this.data = new Uint8Array(sx * sy * sz);
  }

  get(x: number, y: number, z: number): number {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return 0;
    return this.data[x + z * this.sx + y * this.sx * this.sz];
  }

  contains(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  set(x: number, y: number, z: number, b: number): void {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return;
    this.data[x + z * this.sx + y * this.sx * this.sz] = b;
    this.onBlockChanged?.(x, y, z);
  }

  /** 列扫描：该 (x,z) 从顶往下第一个非空气的 y；全空返回 -1 */
  topAt(x: number, z: number): number {
    for (let y = this.sy - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== 0) return y;
    }
    return -1;
  }
}
