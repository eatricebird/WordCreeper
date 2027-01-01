import { describe, it, expect } from 'vitest';
import { rleEncode, rleDecode, encodeWorld, decodeWorldInto } from '../src/store/Rle';
import { World } from '../src/engine/voxel/World';
import { generateIsland } from '../src/game/TerrainGen';

/** 与 TerrainGen 同款的确定性随机，保证测试可复现 */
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

describe('RLE 编解码往返', () => {
  it('伪随机数据（长游程与交替混合）逐字节还原', () => {
    const rand = mulberry32(42);
    const src = new Uint8Array(100_000);
    let i = 0;
    while (i < src.length) {
      if (rand() < 0.3) {
        const run = 1 + Math.floor(rand() * 5000); // 长游程
        src.fill(Math.floor(rand() * 17), i, Math.min(i + run, src.length));
        i += run;
      } else {
        src[i] = Math.floor(rand() * 17); // 交替
        i++;
      }
    }
    const enc = rleEncode(src);
    expect([...rleDecode(enc, src.length)]).toEqual([...src]);
  });

  it('全同值 1 MiB：游程超过 65535 拆成多段', () => {
    const src = new Uint8Array(1024 * 1024).fill(3);
    const enc = rleEncode(src);
    expect(enc.length).toBe(3 * Math.ceil(src.length / 65535));
    expect([...rleDecode(enc, src.length)]).toEqual([...src]);
  });

  it('空数组与单字节', () => {
    expect(rleEncode(new Uint8Array(0)).length).toBe(0);
    expect(rleDecode(new Uint8Array(0), 0).length).toBe(0);
    const one = rleEncode(Uint8Array.of(9));
    expect(one.length).toBe(3);
    expect(rleDecode(one, 1)[0]).toBe(9);
  });

  it('解码拒绝：截断 / 总长不符 / count=0', () => {
    const enc = rleEncode(Uint8Array.of(1, 1, 1, 2, 2));
    expect(() => rleDecode(enc.subarray(0, enc.length - 1), 5)).toThrow(); // 截断
    expect(() => rleDecode(enc, 4)).toThrow(); // 总长超出
    expect(() => rleDecode(enc, 6)).toThrow(); // 总长不足
    const zero = Uint8Array.of(0, 0, 1, 1, 0, 2);
    expect(() => rleDecode(zero, 2)).toThrow(); // count=0
  });
});

describe('RLE 体积', () => {
  it('自然风格模式 1 MiB 编码后 < 200 KB', () => {
    // 模拟世界分层：大量空气 + 石层 + 少量杂色
    const src = new Uint8Array(1024 * 1024);
    const rand = mulberry32(7);
    let i = 400_000;
    while (i < src.length) {
      const run = 1 + Math.floor(rand() * 300);
      src.fill(Math.floor(rand() * 17), i, Math.min(i + run, src.length));
      i += run;
    }
    expect(rleEncode(src).length).toBeLessThan(200 * 1024);
  });

  it('最坏交替模式 ≤ 3×源 + 0', () => {
    const src = new Uint8Array(10_000);
    for (let i = 0; i < src.length; i++) src[i] = i % 2;
    expect(rleEncode(src).length).toBe(3 * src.length);
  });

  it('真实岛屿 RLE 体积在合理范围（打印一次供参考）', () => {
    const w = new World(128, 64, 128);
    generateIsland(w, 20260101);
    const enc = rleEncode(w.data);
    // eslint-disable-next-line no-console
    console.log(`[rle] 128×64×128 岛屿 → ${(enc.length / 1024).toFixed(1)} KB`);
    expect(enc.length).toBeLessThan(512 * 1024);
    expect(enc.length).toBeGreaterThan(0);
  });
});

describe('World 快照还原', () => {
  it('encodeWorld → decodeWorldInto 逐字节还原', () => {
    const w = new World(16, 32, 16);
    const rand = mulberry32(99);
    for (let i = 0; i < w.data.length; i++) {
      if (rand() < 0.1) w.data[i] = Math.floor(rand() * 17);
    }
    const saved = encodeWorld(w);
    const restored = new World(16, 32, 16);
    expect(decodeWorldInto(restored, saved)).toBe(true);
    expect([...restored.data]).toEqual([...w.data]);
  });

  it('尺寸不符 → false 且目标数据不变', () => {
    const w = new World(16, 32, 16);
    w.data.fill(5);
    const saved = encodeWorld(w);
    const other = new World(8, 32, 8);
    other.data.fill(1);
    expect(decodeWorldInto(other, saved)).toBe(false);
    expect([...other.data]).toEqual(new Array(8 * 32 * 8).fill(1));
  });

  it('损坏的 RLE → false 不抛出', () => {
    const restored = new World(16, 32, 16);
    expect(decodeWorldInto(restored, { sx: 16, sy: 32, sz: 16, rle: Uint8Array.of(1, 2, 3) })).toBe(false);
    expect(decodeWorldInto(restored, { sx: 16, sy: 32, sz: 16, rle: new Uint8Array(0) })).toBe(false);
  });
});
