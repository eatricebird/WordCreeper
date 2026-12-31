/**
 * 程序化占位图集（阶段 1 用，阶段 3 换官方纹理时输出契约不变）。
 * 输出：
 *   public/assets/world/atlas.png    256×256，16px tile
 *   public/assets/world/atlas.json   { size, tile, tiles: { name: {x,y} } }
 *   public/assets/world/blocks.json  方块定义（纹理/物理属性）
 *   public/assets/icons/<name>.png   32×32 占位图标
 */
import { PNG } from 'pngjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'assets');
const SIZE = 256;
const TILE = 16;

// 确定性随机，保证每次生成一致
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 每个 tile 一个 16×16 RGBA 画布 */
function makeTile(painter) {
  const px = new Uint8Array(TILE * TILE * 4);
  const rand = mulberry32(42);
  painter(px, rand);
  return px;
}

function setPx(px, x, y, r, g, b, a = 255) {
  const i = (y * TILE + x) * 4;
  px[i] = r;
  px[i + 1] = g;
  px[i + 2] = b;
  px[i + 3] = a;
}

/** 基础色 + 噪声亮度抖动 */
function noiseFill(px, rand, base, jitter = 14) {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const d = Math.round((rand() - 0.5) * 2 * jitter);
      setPx(px, x, y, base[0] + d, base[1] + d, base[2] + d);
    }
  }
}

/** 在 tile 上撒色斑（矿石用） */
function blobs(px, rand, color, count, size = 3) {
  for (let i = 0; i < count; i++) {
    const cx = 2 + Math.floor(rand() * (TILE - 4));
    const cy = 2 + Math.floor(rand() * (TILE - 4));
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        if (dx && dy && rand() < 0.4) continue;
        const x = cx + dx, y = cy + dy;
        if (x < TILE && y < TILE) setPx(px, x, y, color[0], color[1], color[2]);
      }
    }
  }
}

const painters = {
  grass_top: (px, rand) => noiseFill(px, rand, [110, 170, 70], 16),
  dirt: (px, rand) => noiseFill(px, rand, [134, 96, 67], 14),
  grass_side: (px, rand) => {
    noiseFill(px, rand, [134, 96, 67], 14);
    const r2 = mulberry32(7);
    for (let x = 0; x < TILE; x++) {
      const h = 3 + Math.floor(r2() * 2); // 3-4px 绿边
      for (let y = 0; y < h; y++) {
        const d = Math.round((r2() - 0.5) * 20);
        setPx(px, x, y, 110 + d, 170 + d, 70 + d);
      }
    }
  },
  stone: (px, rand) => noiseFill(px, rand, [127, 127, 127], 12),
  cobblestone: (px, rand) => {
    noiseFill(px, rand, [120, 120, 120], 10);
    blobs(px, rand, [90, 90, 90], 7, 4); // 深色卵石
    blobs(px, rand, [150, 150, 150], 5, 3);
  },
  sand: (px, rand) => noiseFill(px, rand, [219, 207, 163], 10),
  gravel: (px, rand) => {
    noiseFill(px, rand, [130, 126, 122], 14);
    blobs(px, rand, [100, 96, 92], 6, 3);
  },
  oak_log: (px, rand) => {
    noiseFill(px, rand, [102, 81, 50], 8);
    const r2 = mulberry32(11);
    for (let x = 0; x < TILE; x += 3) {
      for (let y = 0; y < TILE; y++) {
        if (r2() < 0.7) setPx(px, x, y, 82, 64, 40);
      }
    }
  },
  oak_log_top: (px, rand) => {
    noiseFill(px, rand, [160, 130, 80], 8);
    // 年轮
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (Math.abs((d % 3) - 1.5) < 0.7) setPx(px, x, y, 120, 95, 58);
      }
    }
  },
  oak_leaves: (px, rand) => {
    noiseFill(px, rand, [70, 120, 40], 20);
    const r2 = mulberry32(23);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        if (r2() < 0.22) setPx(px, x, y, 0, 0, 0, 0); // 镂空
      }
    }
  },
  oak_planks: (px, rand) => {
    noiseFill(px, rand, [162, 130, 78], 8);
    for (let y = 3; y < TILE; y += 4) {
      for (let x = 0; x < TILE; x++) setPx(px, x, y, 110, 88, 52); // 板缝
    }
  },
  glass: (px) => {
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const edge = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
        if (edge) setPx(px, x, y, 210, 235, 240, 255);
        else if ((x + y) % 7 === 0 && x < 8) setPx(px, x, y, 235, 245, 250, 140); // 高光斜纹
        else setPx(px, x, y, 255, 255, 255, 0); // 全透明
      }
    }
  },
  bedrock: (px, rand) => {
    noiseFill(px, rand, [70, 70, 70], 26);
    blobs(px, rand, [40, 40, 40], 6, 4);
  },
  coal_ore: (px, rand) => {
    noiseFill(px, rand, [127, 127, 127], 12);
    blobs(px, rand, [35, 35, 35], 4, 3);
  },
  iron_ore: (px, rand) => {
    noiseFill(px, rand, [127, 127, 127], 12);
    blobs(px, rand, [216, 175, 147], 4, 3);
  },
  diamond_ore: (px, rand) => {
    noiseFill(px, rand, [127, 127, 127], 12);
    blobs(px, rand, [93, 236, 245], 4, 3);
  },
  water: (px, rand) => {
    noiseFill(px, rand, [50, 90, 200], 10);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const i = (y * TILE + x) * 4;
        px[i + 3] = 175; // 半透明
      }
    }
  },
  word_ore: (px, rand) => {
    noiseFill(px, rand, [127, 127, 127], 12);
    blobs(px, rand, [250, 216, 90], 5, 3); // 金色斑点（词矿占位）
  },
};

const TILE_ORDER = Object.keys(painters);
const tiles = {};
const atlas = new PNG({ width: SIZE, height: SIZE });
atlas.data.fill(0);

TILE_ORDER.forEach((name, i) => {
  const gx = (i * TILE) % SIZE;
  const gy = Math.floor((i * TILE) / SIZE) * TILE;
  tiles[name] = { x: gx / TILE, y: gy / TILE };
  const px = makeTile(painters[name]);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const si = (y * TILE + x) * 4;
      const di = ((gy + y) * SIZE + gx + x) * 4;
      atlas.data[di] = px[si];
      atlas.data[di + 1] = px[si + 1];
      atlas.data[di + 2] = px[si + 2];
      atlas.data[di + 3] = px[si + 3];
    }
  }
});

// 方块定义（运行时 BlockRegistry 消费；与 MC 1.14+ 纹理命名对齐）
const blocks = {
  grass_block: {
    textures: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' },
    solid: true, opaque: true, alphaPass: false, hardness: 0.6, sound: 'grass',
  },
  dirt: { textures: { top: 'dirt', side: 'dirt', bottom: 'dirt' }, solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'gravel' },
  stone: { textures: { top: 'stone', side: 'stone', bottom: 'stone' }, solid: true, opaque: true, alphaPass: false, hardness: 1.5, sound: 'stone' },
  cobblestone: { textures: { top: 'cobblestone', side: 'cobblestone', bottom: 'cobblestone' }, solid: true, opaque: true, alphaPass: false, hardness: 1.5, sound: 'stone' },
  sand: { textures: { top: 'sand', side: 'sand', bottom: 'sand' }, solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'sand' },
  gravel: { textures: { top: 'gravel', side: 'gravel', bottom: 'gravel' }, solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'gravel' },
  oak_log: { textures: { top: 'oak_log_top', side: 'oak_log', bottom: 'oak_log_top' }, solid: true, opaque: true, alphaPass: false, hardness: 1.2, sound: 'wood' },
  oak_leaves: { textures: { top: 'oak_leaves', side: 'oak_leaves', bottom: 'oak_leaves' }, solid: true, opaque: false, alphaPass: true, hardness: 0.3, sound: 'grass' },
  oak_planks: { textures: { top: 'oak_planks', side: 'oak_planks', bottom: 'oak_planks' }, solid: true, opaque: true, alphaPass: false, hardness: 1.2, sound: 'wood' },
  glass: { textures: { top: 'glass', side: 'glass', bottom: 'glass' }, solid: true, opaque: false, alphaPass: true, hardness: 0.5, sound: 'glass' },
  bedrock: { textures: { top: 'bedrock', side: 'bedrock', bottom: 'bedrock' }, solid: true, opaque: true, alphaPass: false, hardness: -1, sound: 'stone' },
  coal_ore: { textures: { top: 'coal_ore', side: 'coal_ore', bottom: 'coal_ore' }, solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  iron_ore: { textures: { top: 'iron_ore', side: 'iron_ore', bottom: 'iron_ore' }, solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  diamond_ore: { textures: { top: 'diamond_ore', side: 'diamond_ore', bottom: 'diamond_ore' }, solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  water: { textures: { top: 'water', side: 'water', bottom: 'water' }, solid: false, opaque: false, alphaPass: true, hardness: -1, sound: 'water' },
  word_ore: { textures: { top: 'word_ore', side: 'word_ore', bottom: 'word_ore' }, solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
};

// 32×32 占位图标：tile 平均色 + 右下压暗
mkdirSync(join(OUT, 'icons'), { recursive: true });
function avgColor(px) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
  }
  n = n || 1;
  return [r / n, g / n, b / n];
}
for (const name of TILE_ORDER) {
  const px = makeTile(painters[name]);
  const [r, g, b] = avgColor(px);
  const icon = new PNG({ width: 32, height: 32 });
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dark = x + y > 38 ? 0.6 : 1; // 右下角压暗，假装立体
      const i = (y * 32 + x) * 4;
      icon.data[i] = r * dark;
      icon.data[i + 1] = g * dark;
      icon.data[i + 2] = b * dark;
      icon.data[i + 3] = 255;
    }
  }
  writeFileSync(join(OUT, 'icons', `${name}.png`), PNG.sync.write(icon));
}

mkdirSync(join(OUT, 'world'), { recursive: true });
writeFileSync(join(OUT, 'world', 'atlas.png'), PNG.sync.write(atlas));
writeFileSync(join(OUT, 'world', 'atlas.json'), JSON.stringify({ size: SIZE, tile: TILE, tiles }, null, 1));
writeFileSync(join(OUT, 'world', 'blocks.json'), JSON.stringify(blocks, null, 1));
console.log(`atlas: ${TILE_ORDER.length} tiles → public/assets/world/atlas.png`);
console.log(`blocks: ${Object.keys(blocks).length} defs, icons: ${TILE_ORDER.length}`);
