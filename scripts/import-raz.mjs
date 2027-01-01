/**
 * RAZ 精简版 Excel → public/words/raz/<level>.json + index.json（PLAN.md 阶段 4）。
 * 只导入内置级别 AA–G（src/words/types.ts 的 RAZ_LEVELS），其余 sheet 打印后跳过。
 * 解析规则在 src/words/parseDeck.ts（与浏览器端自定义词库导入共用），本脚本只做 IO。
 *
 * 用法：node scripts/import-raz.mjs [--xlsx <路径>]
 * 输入：根目录第一个文件名含"精简版"的 .xlsx（gitignore；可用 --xlsx 指定其他路径）
 * 输出：public/words/raz/<level>.json（紧凑）+ index.json（缩进 1，沿旧脚本惯例）
 *
 * 依赖 Node ≥23.6 的原生 TypeScript 类型剥离直接 import .ts 解析器，
 * 不再把逻辑复制进脚本（旧脚本内联复制数据的做法不再沿用）。
 */
import XLSX from 'xlsx';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

if (!process.features.typescript) {
  console.error('本脚本依赖 Node ≥23.6 的原生 .ts 类型剥离，请用 Node 24 LTS 运行。');
  process.exit(1);
}

const argOf = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const { RAZ_LEVELS } = await import('../src/words/types.ts');
const { parseRazRows } = await import('../src/words/parseDeck.ts');

const argXlsx = argOf('--xlsx');
const srcPath = argXlsx
  ? resolve(process.cwd(), argXlsx)
  : join(ROOT, readdirSync(ROOT).find((f) => f.endsWith('.xlsx') && f.includes('精简版')) ?? '');
if (!srcPath || !existsSync(srcPath)) {
  console.error(`找不到词库 Excel（${srcPath || '根目录无 *精简版*.xlsx'}）。可用 --xlsx 指定路径。`);
  process.exit(1);
}
console.log(`读取: ${srcPath}`);
const wb = XLSX.readFile(srcPath, { cellHTML: false });

const missing = RAZ_LEVELS.filter((l) => !wb.Sheets[l]);
if (missing.length) {
  console.error(`缺少级别 sheet: ${missing.join(', ')}`);
  process.exit(1);
}
const skipped = wb.SheetNames.filter((n) => !RAZ_LEVELS.includes(n));
if (skipped.length) console.log(`跳过未启用/非级别 sheet: ${skipped.join(', ')}`);

const outDir = join(ROOT, 'public', 'words', 'raz');
mkdirSync(outDir, { recursive: true });

const indexLevels = [];
let total = 0;
let totalWithDef = 0;
let totalPhrases = 0;
for (const level of RAZ_LEVELS) {
  // 第 1 行是合并标题、第 2 行是表头，数据从第 3 行起（blankrows 保持行号对齐）
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[level], {
    header: ['seq', 'word', 'phonetic', 'def'],
    defval: '',
    blankrows: true,
  }).slice(2);

  const { entries, diag } = parseRazRows(rows, level);
  writeFileSync(join(outDir, `${level}.json`), JSON.stringify({ level, deckId: `raz:${level}`, words: entries }));

  const withDef = entries.filter((w) => w.defZh).length;
  const phrases = entries.filter((w) => w.isPhrase).length;
  total += entries.length;
  totalWithDef += withDef;
  totalPhrases += phrases;
  indexLevels.push({ level, deckId: `raz:${level}`, file: `raz/${level}.json`, count: entries.length, withDef, phrases });

  console.log(
    `${level.padEnd(3)} ${String(entries.length).padStart(4)} 词  无释义 ${String(diag.noDef).padStart(3)}` +
    `  短语 ${String(phrases).padStart(3)}  剥词性 ${String(diag.posStripped).padStart(2)}` +
    `  音标修复 ${String(diag.phoneticFixed).padStart(2)}  专名跳行 ${diag.properNameSkipped}` +
    `  去重 ${diag.dupDropped}  空行 ${diag.emptyRows}`,
  );
}

writeFileSync(join(outDir, 'index.json'), JSON.stringify({ version: 1, total, levels: indexLevels }, null, 1));

// 清掉以前版本可能留下的多余级别文件（如将来 RAZ_LEVELS 收缩）
for (const f of readdirSync(outDir)) {
  if (f === 'index.json' || RAZ_LEVELS.some((l) => f === `${l}.json`)) continue;
  console.log(`删除多余文件: ${f}`);
  rmSync(join(outDir, f));
}

console.log(`完成: ${total} 词 / ${RAZ_LEVELS.length} 级（有释义 ${totalWithDef}，短语 ${totalPhrases}）→ ${outDir}`);
