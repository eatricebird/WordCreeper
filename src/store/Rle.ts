/**
 * 游程编码（存档用，PLAN.md 第 6 节）。纯函数，供 SaveStore 压缩世界方块数据。
 * 格式：[count u16 LE][value u8] 重复；count ∈ [1, 65535]，超长游程拆成多段。
 * 自然岛屿大部分是空气/石头的长游程，1 MiB 世界压缩后预计几十 KB。
 */
import type { World } from '../engine/voxel/World';

/** 存档里的世界快照（整个方块数组压缩后原样还原，生成器以后改动不影响旧档） */
export interface SavedWorld {
  sx: number;
  sy: number;
  sz: number;
  rle: Uint8Array;
}

const MAX_RUN = 65535;

/** 游程编码（两遍：先数游程精确分配，避免动态数组） */
export function rleEncode(src: Uint8Array): Uint8Array {
  let runs = 0;
  let i = 0;
  while (i < src.length) {
    const v = src[i];
    let run = 1;
    while (run < MAX_RUN && i + run < src.length && src[i + run] === v) run++;
    runs++;
    i += run;
  }
  const out = new Uint8Array(runs * 3);
  let o = 0;
  i = 0;
  while (i < src.length) {
    const v = src[i];
    let run = 1;
    while (run < MAX_RUN && i + run < src.length && src[i + run] === v) run++;
    out[o] = run & 0xff;
    out[o + 1] = (run >> 8) & 0xff;
    out[o + 2] = v;
    o += 3;
    i += run;
  }
  return out;
}

/** 解码到恰好 expectedLen 字节；格式不合法（截断/count=0/总长不符）一律 throw */
export function rleDecode(src: Uint8Array, expectedLen: number): Uint8Array {
  if (src.length % 3 !== 0) throw new Error('RLE 长度不是 3 的倍数');
  const out = new Uint8Array(expectedLen);
  let o = 0;
  for (let i = 0; i < src.length; i += 3) {
    const count = src[i] | (src[i + 1] << 8);
    if (count === 0) throw new Error('RLE 游程为 0');
    if (o + count > expectedLen) throw new Error('RLE 总长超出');
    out.fill(src[i + 2], o, o + count);
    o += count;
  }
  if (o !== expectedLen) throw new Error('RLE 总长不足');
  return out;
}

/** 世界 → 可存档快照 */
export function encodeWorld(world: World): SavedWorld {
  return { sx: world.sx, sy: world.sy, sz: world.sz, rle: rleEncode(world.data) };
}

/**
 * 快照原地还原到 world。先解码校验，全部通过才一次性 `data.set()`——
 * 绝不逐块走 world.set()（那会触发上百万次区块重建回调）。
 * 尺寸不符 / 解码失败 → false（调用方按"无存档"重新生成）。
 */
export function decodeWorldInto(world: World, saved: SavedWorld): boolean {
  if (!saved || saved.sx !== world.sx || saved.sy !== world.sy || saved.sz !== world.sz) return false;
  if (!(saved.rle instanceof Uint8Array)) return false;
  try {
    const data = rleDecode(saved.rle, world.data.length);
    world.data.set(data);
    return true;
  } catch {
    return false;
  }
}
