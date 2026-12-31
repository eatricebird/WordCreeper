/**
 * 官方纹理 → 游戏图集（PLAN.md 5.1）。
 * 输入：mc_assets_raw/textures/block/*.png（extract-mc-assets.mjs 的输出）
 * 输出（MC 衍生物 → public/assets/mc/，已 gitignore，绝不入库）：
 *   public/assets/mc/world/atlas.png / atlas.json / blocks.json
 *   public/assets/mc/icons/<tile>.png（32×32）
 *   public/assets/mc/environment/（太阳/云，供 Sky 用）
 * 运行时 Atlas.loadAtlas 优先加载 /assets/mc/，失败回退 /assets/world/ 占位。
 */
import { PNG } from 'pngjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'mc_assets_raw', 'textures', 'block');
const RAW_ENV = join(ROOT, 'mc_assets_raw', 'textures', 'environment');
const OUT = join(ROOT, 'public', 'assets', 'mc');
const SIZE = 256;
const TILE = 16;

if (!existsSync(RAW)) {
  console.error('先运行 node scripts/extract-mc-assets.mjs 提取官方资源');
  process.exit(1);
}

// ---- 基础工具 ----
function load16(name) {
  const p = join(RAW, `${name}.png`);
  if (!existsSync(p)) throw new Error(`缺少官方纹理: ${name}.png`);
  const png = PNG.sync.read(readFileSync(p));
  const out = new Uint8Array(TILE * TILE * 4);
  // 动画条（如 water_still 16×512）取左上首帧；非 16 宽的按左上裁剪
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const si = (y * png.width + x) * 4;
      const di = (y * TILE + x) * 4;
      out[di] = png.data[si];
      out[di + 1] = png.data[si + 1];
      out[di + 2] = png.data[si + 2];
      out[di + 3] = png.data[si + 3];
    }
  }
  return out;
}

function tint(px, [r, g, b]) {
  const out = new Uint8Array(px);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = Math.min(255, (out[i] * r) / 255);
    out[i + 1] = Math.min(255, (out[i + 1] * g) / 255);
    out[i + 2] = Math.min(255, (out[i + 2] * b) / 255);
  }
  return out;
}

/** 把 ov（含 alpha）叠加到 dst 上 */
function overlay(dst, ov) {
  const out = new Uint8Array(dst);
  for (let i = 0; i < out.length; i += 4) {
    const a = ov[i + 3] / 255;
    out[i] = ov[i] * a + out[i] * (1 - a);
    out[i + 1] = ov[i + 1] * a + out[i + 1] * (1 - a);
    out[i + 2] = ov[i + 2] * a + out[i + 2] * (1 - a);
  }
  return out;
}

/** 在 tile 上画一个金色像素问号（词矿标识） */
function questionMark(px) {
  const out = new Uint8Array(px);
  const G = [255, 216, 90, 255];
  const S = [140, 110, 30, 255]; // 阴影
  const rows = [
    ' XXXX ',
    'XX  XX',
    'XX  XX',
    '   XX ',
    '  XX  ',
    '      ',
    '  XX  ',
    '  XX  ',
  ];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== 'X') continue;
      const px5 = 5 + x;
      const py = 4 + y;
      const i = (py * TILE + px5) * 4;
      const shadow = (i + TILE * 4) < out.length;
      out[i] = G[0];
      out[i + 1] = G[1];
      out[i + 2] = G[2];
      out[i + 3] = 255;
      if (shadow && y === 7) {
        const j = i + TILE * 4;
        out[j] = S[0];
        out[j + 1] = S[1];
        out[j + 2] = S[2];
        out[j + 3] = 255;
      }
    }
  });
  return out;
}

// ---- 生成各 tile ----
const GRASS = [145, 189, 89]; // #91BD59
const LEAVES = [119, 171, 47]; // #77AB2F
const WATER = [63, 118, 228]; // #3F76E4

const tiles = {};
function put(name, px) {
  tiles[name] = px;
}

put('grass_block_top', tint(load16('grass_block_top'), GRASS));
{
  const side = load16('grass_block_side');
  const ov = tint(load16('grass_block_side_overlay'), GRASS);
  put('grass_block_side', overlay(side, ov));
}
put('dirt', load16('dirt'));
put('stone', load16('stone'));
put('cobblestone', load16('cobblestone'));
put('sand', load16('sand'));
put('gravel', load16('gravel'));
put('oak_log', load16('oak_log'));
put('oak_log_top', load16('oak_log_top'));
put('oak_leaves', tint(load16('oak_leaves'), LEAVES));
put('oak_planks', load16('oak_planks'));
put('glass', load16('glass'));
put('bedrock', load16('bedrock'));
put('coal_ore', load16('coal_ore'));
put('iron_ore', load16('iron_ore'));
const dia = load16('diamond_ore');
put('diamond_ore', dia);
put('word_ore', questionMark(new Uint8Array(dia)));
{
  // 水：裁首帧 + 染色，保留原 alpha（约 180）
  put('water_still', tint(load16('water_still'), WATER));
}
for (let i = 0; i <= 9; i++) put(`destroy_stage_${i}`, load16(`destroy_stage_${i}`));

// ---- 拼 256×256 图集 ----
const names = Object.keys(tiles);
if (names.length > 16 * 16) throw new Error('tile 数量超出 256×256 图集容量');
const atlas = new PNG({ width: SIZE, height: SIZE });
atlas.data.fill(0);
const tileMap = {};
names.forEach((name, i) => {
  const gx = (i * TILE) % SIZE;
  const gy = Math.floor((i * TILE) / SIZE) * TILE;
  tileMap[name] = { x: gx / TILE, y: gy / TILE };
  const px = tiles[name];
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

// ---- 方块定义（与占位版同契约，运行时无感知）----
const T = (n) => ({ top: n, side: n, bottom: n });
const blocks = {
  grass_block: { textures: { top: 'grass_block_top', side: 'grass_block_side', bottom: 'dirt' }, solid: true, opaque: true, alphaPass: false, hardness: 0.6, sound: 'grass' },
  dirt: { textures: T('dirt'), solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'gravel' },
  stone: { textures: T('stone'), solid: true, opaque: true, alphaPass: false, hardness: 1.5, sound: 'stone' },
  cobblestone: { textures: T('cobblestone'), solid: true, opaque: true, alphaPass: false, hardness: 1.5, sound: 'stone' },
  sand: { textures: T('sand'), solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'sand' },
  gravel: { textures: T('gravel'), solid: true, opaque: true, alphaPass: false, hardness: 0.75, sound: 'gravel' },
  oak_log: { textures: { top: 'oak_log_top', side: 'oak_log', bottom: 'oak_log_top' }, solid: true, opaque: true, alphaPass: false, hardness: 1.2, sound: 'wood' },
  oak_leaves: { textures: T('oak_leaves'), solid: true, opaque: false, alphaPass: true, hardness: 0.3, sound: 'grass' },
  oak_planks: { textures: T('oak_planks'), solid: true, opaque: true, alphaPass: false, hardness: 1.2, sound: 'wood' },
  glass: { textures: T('glass'), solid: true, opaque: false, alphaPass: true, hardness: 0.5, sound: 'glass' },
  bedrock: { textures: T('bedrock'), solid: true, opaque: true, alphaPass: false, hardness: -1, sound: 'stone' },
  coal_ore: { textures: T('coal_ore'), solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  iron_ore: { textures: T('iron_ore'), solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  diamond_ore: { textures: T('diamond_ore'), solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
  water: { textures: T('water_still'), solid: false, opaque: false, alphaPass: true, hardness: -1, sound: 'water' },
  word_ore: { textures: T('word_ore'), solid: true, opaque: true, alphaPass: false, hardness: 2.0, sound: 'stone' },
};

// ---- 32×32 图标（真实纹理均色 + 明暗面）----
function avgColor(px) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
  }
  n = n || 1;
  return [r / n, g / n, b / n];
}
mkdirSync(join(OUT, 'icons'), { recursive: true });
for (const name of names) {
  const [r, g, b] = avgColor(tiles[name]);
  const icon = new PNG({ width: 32, height: 32 });
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dark = x + y > 38 ? 0.6 : 1;
      const i = (y * 32 + x) * 4;
      icon.data[i] = r * dark;
      icon.data[i + 1] = g * dark;
      icon.data[i + 2] = b * dark;
      icon.data[i + 3] = 255;
    }
  }
  writeFileSync(join(OUT, 'icons', `${name}.png`), PNG.sync.write(icon));
}

// ---- 输出 ----
mkdirSync(join(OUT, 'world'), { recursive: true });
writeFileSync(join(OUT, 'world', 'atlas.png'), PNG.sync.write(atlas));
writeFileSync(join(OUT, 'world', 'atlas.json'), JSON.stringify({ size: SIZE, tile: TILE, tiles: tileMap }, null, 1));
writeFileSync(join(OUT, 'world', 'blocks.json'), JSON.stringify(blocks, null, 1));

// 环境贴图（太阳/云）→ Sky 用
if (existsSync(RAW_ENV)) {
  mkdirSync(join(OUT, 'environment'), { recursive: true });
  for (const f of readdirSync(RAW_ENV)) {
    if (f.endsWith('.png')) copyFileSync(join(RAW_ENV, f), join(OUT, 'environment', f));
  }
  const cel = join(RAW_ENV, 'celestial');
  if (existsSync(cel)) {
    for (const f of readdirSync(cel)) {
      if (f.endsWith('.png')) copyFileSync(join(cel, f), join(OUT, 'environment', f));
    }
  }
}
console.log(`官方图集: ${names.length} tiles（含 destroy_stage×10 + word_ore）→ public/assets/mc/world/`);
console.log(`blocks: ${Object.keys(blocks).length} defs, icons: ${names.length}`);
