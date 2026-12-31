/**
 * 官方音效 → 双格式（PLAN.md 5.2）。
 * Android/Chrome 原生用 .ogg（直接拷贝，零转码）；Safari 不支持 Ogg → .m4a (AAC)。
 * 输出：public/assets/mc/sounds/<event>_<n>.ogg/.m4a + 清单 public/assets/mc/sounds.json
 * 运行时 Sfx.ts 用 canPlayType 二选一加载。
 * ffmpeg：优先用 FFMPEG 环境变量，否则用 PATH 上的 ffmpeg（本机已有 8.0.1）。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'mc_assets_raw');
const OUT = join(ROOT, 'public', 'assets', 'mc', 'sounds');

const EVENTS = [
  'block.stone.hit', 'block.stone.break', 'block.stone.place', 'block.stone.step',
  'block.grass.hit', 'block.grass.break', 'block.grass.place', 'block.grass.step',
  'block.gravel.hit', 'block.gravel.break', 'block.gravel.place', 'block.gravel.step',
  'block.sand.hit', 'block.sand.break', 'block.sand.place', 'block.sand.step',
  'block.wood.hit', 'block.wood.break', 'block.wood.place', 'block.wood.step',
  'block.glass.hit', 'block.glass.break', 'block.glass.place', 'block.glass.step',
  'ui.button.click',
  'entity.experience_orb.pickup',
  'entity.player.levelup',
  'block.note_block.bass',
];

if (!existsSync(join(RAW, 'sounds.json'))) {
  console.error('先运行 node scripts/extract-mc-assets.mjs');
  process.exit(1);
}

const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
function toM4a(src, dest) {
  execFileSync(ffmpeg, ['-y', '-i', src, '-c:a', 'aac', '-b:a', '96k', '-ac', '1', dest], { stdio: 'pipe' });
}

const soundsJson = JSON.parse(readFileSync(join(RAW, 'sounds.json'), 'utf8'));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const manifest = {};
let okEvents = 0;
for (const ev of EVENTS) {
  const def = soundsJson[ev];
  if (!def) {
    console.warn(`缺失事件: ${ev}`);
    continue;
  }
  const list = def.sounds ?? (Array.isArray(def) ? def : [def]);
  const entry = { volume: def.volume ?? 1, pitch: def.pitch ?? 1, ogg: [], m4a: [] };
  let idx = 0;
  for (const s of list) {
    const name = typeof s === 'string' ? s : s.name;
    if (!name) continue;
    const rel = `sounds/${name}.ogg`;
    const src = join(RAW, rel);
    if (!existsSync(src)) continue;
    const base = `${ev}_${idx++}`;
    // ogg 原样拷贝
    copyFileSync(src, join(OUT, `${base}.ogg`));
    entry.ogg.push(`${base}.ogg`);
    // m4a（Safari 兜底）
    try {
      toM4a(src, join(OUT, `${base}.m4a`));
      entry.m4a.push(`${base}.m4a`);
    } catch (e) {
      console.warn(`ffmpeg 转码失败 ${basename(src)}：${e.message.slice(0, 80)}`);
    }
  }
  if (entry.ogg.length > 0) {
    manifest[ev] = entry;
    okEvents++;
  }
}

writeFileSync(join(OUT, '..', 'sounds.json'), JSON.stringify(manifest, null, 1));
console.log(`音效事件: ${okEvents}/${EVENTS.length} → public/assets/mc/sounds/`);
