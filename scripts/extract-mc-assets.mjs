/**
 * 从本机 Minecraft Java 版提取官方资源（自用，输出目录已 gitignore）。
 * 用法：node scripts/extract-mc-assets.mjs [--jar <路径>] [--mc-dir <路径>]
 *   jar      默认自动找 <mc-dir>/versions/<最新>/jar
 *   mc-dir   默认 %APPDATA%\.minecraft（HMCL 等启动器用 --mc-dir 指定）
 * 输出 mc_assets_raw/：
 *   textures/block/*.png       方块纹理
 *   textures/environment/*.png 天空/云/日月
 *   sounds.json                音效事件清单
 *   sounds/.../*.ogg           音效原文件（按 sounds.json 引用解析）
 */
import AdmZip from 'adm-zip';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'mc_assets_raw');

// ---- 参数 ----
const args = process.argv.slice(2);
function argOf(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}
const mcDir = argOf('--mc-dir') ?? join(process.env.APPDATA ?? '', '.minecraft');
let jarPath = argOf('--jar');

// ---- 自动找最新版本 jar ----
if (!jarPath) {
  const versionsDir = join(mcDir, 'versions');
  if (!existsSync(versionsDir)) {
    console.error(`找不到版本目录：${versionsDir}（用 --mc-dir 或 --jar 指定）`);
    process.exit(1);
  }
  const latest = readdirSync(versionsDir)
    .filter((n) => statSync(join(versionsDir, n)).isDirectory())
    .sort((a, b) => (statSync(join(versionsDir, b)).mtimeMs - statSync(join(versionsDir, a)).mtimeMs))[0];
  jarPath = join(versionsDir, latest, `${latest}.jar`);
  console.log(`自动选择版本: ${latest}`);
}
if (!existsSync(jarPath)) {
  console.error(`jar 不存在: ${jarPath}`);
  process.exit(1);
}
console.log(`jar: ${jarPath}`);

// MC 资源根（启动器下载的 objects/indexes；与 jar 同一 mc 根，也可被 --mc-dir 覆盖）
const assetsDir = existsSync(join(mcDir, 'assets')) ? join(mcDir, 'assets') : join(dirname(jarPath), '..', '..', 'assets');

const zip = new AdmZip(jarPath);
mkdirSync(OUT, { recursive: true });

// ---- 1. 从 jar 提取纹理 ----
const wantPrefixes = ['assets/minecraft/textures/block/', 'assets/minecraft/textures/environment/'];
let texCount = 0;
for (const entry of zip.getEntries()) {
  const name = entry.entryName;
  if (!wantPrefixes.some((p) => name.startsWith(p)) || !name.endsWith('.png')) continue;
  const rel = name.slice('assets/minecraft/textures/'.length);
  const dest = join(OUT, 'textures', rel);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, entry.getData());
  texCount++;
}
console.log(`纹理: ${texCount} 个 → mc_assets_raw/textures/`);

// ---- 2. 从资源索引提取 sounds.json + 音效 ogg ----
// 现代版 jar 不含音效文件，它们按 sha1 存在 <mc>/assets/objects/<前2位>/<hash>
const indexFiles = existsSync(join(assetsDir, 'indexes'))
  ? readdirSync(join(assetsDir, 'indexes')).filter((n) => n.endsWith('.json'))
  : [];
if (indexFiles.length === 0) {
  console.warn('⚠️ 未找到资源索引（indexes/*.json），跳过音效提取');
  process.exit(0);
}
const indexName = indexFiles.sort().at(-1);
const index = JSON.parse(readFileSync(join(assetsDir, 'indexes', indexName), 'utf8'));
console.log(`资源索引: ${indexName}（${Object.keys(index.objects).length} 个对象）`);

function extractObject(objPath, dest) {
  const obj = index.objects[objPath];
  if (!obj) return false;
  const hash = obj.hash;
  const src = join(assetsDir, 'objects', hash.slice(0, 2), hash);
  if (!existsSync(src)) return false;
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  return true;
}

// sounds.json（含事件 → 文件映射）
const soundsJsonOk = extractObject('minecraft/sounds.json', join(OUT, 'sounds.json'));
console.log(`sounds.json: ${soundsJsonOk ? '✓' : '✗ 未在索引中'}`);

// 本项目需要的音效事件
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

if (soundsJsonOk) {
  const soundsJson = JSON.parse(readFileSync(join(OUT, 'sounds.json'), 'utf8'));
  let ok = 0;
  let miss = [];
  for (const ev of EVENTS) {
    const def = soundsJson[ev];
    if (!def) {
      miss.push(ev);
      continue;
    }
    const sounds = def.sounds ?? (Array.isArray(def) ? def : [def]);
    let copied = 0;
    sounds.forEach((s, i) => {
      const name = typeof s === 'string' ? s : s.name;
      if (!name) return;
      const objPath = `minecraft/${name.startsWith('sounds/') ? name : `sounds/${name}`}.ogg`;
      const rel = objPath.slice('minecraft/'.length);
      if (extractObject(objPath, join(OUT, rel))) copied++;
    });
    if (copied > 0) ok++;
    else miss.push(ev);
  }
  console.log(`音效事件: ${ok}/${EVENTS.length} 提取成功${miss.length ? `，缺失: ${miss.join(', ')}` : ''}`);
}
console.log('完成。');
