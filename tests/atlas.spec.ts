import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 图集契约测试：官方图集（public/assets/mc/world/）或占位图集
 * （public/assets/world/）至少存在一个，且结构满足运行时约定。
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const official = join(ROOT, 'public', 'assets', 'mc', 'world');
const placeholder = join(ROOT, 'public', 'assets', 'world');

const base = existsSync(join(official, 'atlas.json')) ? official : placeholder;
const atlas = JSON.parse(readFileSync(join(base, 'atlas.json'), 'utf8'));
const blocks = JSON.parse(readFileSync(join(base, 'blocks.json'), 'utf8'));

describe('纹理图集契约', () => {
  it('尺寸为 256×256、tile 16', () => {
    expect(atlas.size).toBe(256);
    expect(atlas.tile).toBe(16);
  });

  it('所有 tile 坐标在图集范围内且不重复', () => {
    const seen = new Set<string>();
    for (const [name, t] of Object.entries<{ x: number; y: number }>(atlas.tiles)) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThan(atlas.size / atlas.tile);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeLessThan(atlas.size / atlas.tile);
      const key = `${t.x},${t.y}`;
      expect(seen.has(key), `tile 重叠: ${name}`).toBe(false);
      seen.add(key);
    }
  });

  it('blocks.json 引用的纹理都存在于图集', () => {
    for (const [block, def] of Object.entries<{ textures: Record<string, string> }>(blocks)) {
      for (const face of ['top', 'side', 'bottom']) {
        const name = def.textures[face];
        expect(atlas.tiles[name], `${block}.${face} → ${name} 缺失`).toBeDefined();
      }
    }
  });

  it('必处方块定义齐全（运行时 BlockRegistry 依赖）', () => {
    for (const name of [
      'grass_block', 'dirt', 'stone', 'cobblestone', 'sand', 'gravel',
      'oak_log', 'oak_leaves', 'oak_planks', 'glass', 'bedrock',
      'coal_ore', 'iron_ore', 'diamond_ore', 'water', 'word_ore',
    ]) {
      expect(blocks[name], `缺少方块定义: ${name}`).toBeDefined();
    }
  });

  it('atlas.png 存在', () => {
    expect(existsSync(join(base, 'atlas.png'))).toBe(true);
  });
});
