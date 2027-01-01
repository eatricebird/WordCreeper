/**
 * RAZ 行解析器（PLAN.md 阶段 4）。与 SheetJS 解耦：吃普通行对象，
 * Node 脚本（scripts/import-raz.mjs）与浏览器端自定义词库导入共用。
 * 注意：引 ./types 只能用 import type —— Node 原生类型剥离会把
 * `import { type X }` 内联形式留成空 import，无扩展名解析会失败。
 */
import type { WordEntry } from './types';

/** 精简版 Excel 的一行（sheet_to_json header 数组映射，值类型不可信） */
export interface RawRazRow {
  seq?: unknown;
  word?: unknown;
  phonetic?: unknown;
  def?: unknown;
}

/** 解析诊断计数（导入脚本打印 + 契约测试断言） */
export interface RazDiag {
  /** 输入行数（表头之后的全部行，含垃圾行） */
  rows: number;
  /** 产出条目数 */
  parsed: number;
  /** 单词格为空的垃圾行（AA 末尾 2 行） */
  emptyRows: number;
  /** 剥掉的 NBSP 词性尾巴（"ago ad" 型） */
  posStripped: number;
  /** deck 内同词碰撞丢弃/替换的条数 */
  dupDropped: number;
  /** 无释义（源为 -） */
  noDef: number;
  /** 无音标 */
  noPhonetic: number;
  /** 音标 ASCII→IPA 修正的条数 */
  phoneticFixed: number;
  /** 首行是专名义项被跳行的条数（candy → 坎迪（女名）跳过取糖果） */
  properNameSkipped: number;
}

export interface RazParseResult {
  entries: WordEntry[];
  diag: RazDiag;
}

/** 词性缩写白名单（长词优先）。白名单而非通用 [a-z]+. 防止把 e.g. 之类误当词性 */
const POS_PARTS = ['interj', 'adj', 'adv', 'abbr', 'prep', 'pron', 'num', 'phr', 'conj', 'aux', 'det', 'symb', 'art', 'vt', 'vi', 'int', 'n', 'v'].join('|');
/** `vt. & vi.` / `vi., vt. & n.` 组合词性（实测只有 & 与 , 两种连接） */
const POS_PREFIX = new RegExp(`^((?:${POS_PARTS})\\.(?:\\s*(?:&|,)\\s*(?:${POS_PARTS})\\.)*)\\s*`);
/** 专名义项标记：首行含它且还有后续行 → 跳过该行 */
const PROPER_NAME = /（(?:女名|男名|人名|姓氏|地名|姓)）/;
/** 各类不间断空格（实测源数据用 U+00A0 分隔词与词性尾巴） */
const NBSP = new RegExp('[' + String.fromCharCode(0xa0, 0x202f, 0x2007) + ']');
/** NBSP 词性尾巴：实测 155 处全部是 NBSP 分隔，尾巴只有 ad(=adv.)/pro(=pron.)。
 *  普通空格结尾的 "personal ad" 是真短语，不能碰 */
const NBSP_POS = new RegExp(`${NBSP.source}(?:ad|pro)$`);

export interface CleanedWord {
  word: string;
  /** 清洗后仍含空格 → 短语，跳过拼写题 */
  isPhrase: boolean;
  /** 剥掉了 NBSP 词性尾巴 */
  posStripped: boolean;
}

/** 单词清洗：剥 NBSP 词性尾巴 → NBSP 转空格 → 折叠空白 */
export function cleanWord(raw: string): CleanedWord {
  let word = raw.trim();
  let posStripped = false;
  if (NBSP_POS.test(word)) {
    word = word.replace(NBSP_POS, '');
    posStripped = true;
  }
  word = word.replace(NBSP, ' ').replace(/\s+/g, ' ').trim();
  return { word, isPhrase: word.length > 0 && /\s/.test(word), posStripped };
}

/**
 * 音标规范化。源数据（实测）：ASCII ' : , 顶替 IPA ˈ ː ˌ（448/43/61 处）、
 * 全角 ； 顶替变体分隔符（3 处）、1 处 [[ 笔误。[] 方括号保留直接显示。
 */
export function normalizePhonetic(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const t = raw.trim();
  if (!t || t === '-') return undefined;
  return t
    .replaceAll('\'', 'ˈ')
    .replaceAll(':', 'ː')
    .replaceAll(',', 'ˌ')
    .replaceAll('；', ';')
    .replace('[[', '[')
    // 词性注音标签（desert/tear 共 4 处）。不能泛删括号：(r)、(ə) 是儿化/弱读标记
    .replace(/\(for [vn]\.\)\s*/g, '');
}

export interface ParsedDef {
  /** 首义项词性，无词性前缀时缺省 */
  pos?: string;
  /** 单一主释义；源为 - / 空时缺省 */
  defZh?: string;
  /** 首行是专名义项被跳过 */
  properNameSkipped?: boolean;
}

/**
 * 取"尽量简单"的单一主释义（用户决策）：首个非空行（专名行跳过）→
 * 剥词性前缀与 [域] 标签 → 取首个分号段 → 去括号注音。
 * "n. 小汽车；轿车" → n. 小汽车；"vt. & vi. （swung，swung）（使）摆动" → 摆动。
 */
export function parseDefinition(raw: string | undefined): ParsedDef {
  if (typeof raw !== 'string') return {};
  const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter((s) => s !== '' && s !== '-');
  let properNameSkipped = false;
  while (lines.length > 1 && PROPER_NAME.test(lines[0])) {
    lines.shift();
    properNameSkipped = true;
  }
  if (lines.length === 0) return properNameSkipped ? { properNameSkipped } : {};
  let line = lines[0];

  const m = POS_PREFIX.exec(line);
  if (m) {
    const rest = line.slice(m[1].length).trim();
    if (rest) line = rest;
  }
  const pos = m && line !== lines[0] ? m[1] : undefined;
  // 顿号后跟域标签 = 另一个带学科标签的同义释义（农家，[农工] 农舍）→ 只留前者
  line = line.split(/，\s*(?=\[)/)[0];
  // 域标签全局剥：n. [植] 橡子、（美）[电影] 电影
  line = line.replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // 去括号注音（（swung，swung）（使）摆动 → 摆动）；括号里有 ，/; 所以必须在切段之前去；
  // 全被去空则退回未去括号的原文
  const noParen = line.replace(/（[^（）]*）/g, '').replace(/\([^()]*\)/g, '').replace(/\s{2,}/g, ' ').trim();
  line = (noParen || line).trim();
  // 首个分号/顿号段（用户决策"尽量简单"：同义词并列只取第一个；全半角都切）
  const defZh = line.split(/[；;，,]/)[0].replace(/[；。，;,、.]+$/, '').trim();
  if (!defZh) return properNameSkipped ? { properNameSkipped } : {};
  return properNameSkipped ? { pos, defZh, properNameSkipped } : { pos, defZh };
}

/** 解析一个级别 sheet 的数据行 → WordEntry 列表 + 诊断计数 */
export function parseRazRows(rows: RawRazRow[], level: string): RazParseResult {
  const deckId = `raz:${level}`;
  const diag: RazDiag = {
    rows: rows.length, parsed: 0, emptyRows: 0, posStripped: 0, dupDropped: 0,
    noDef: 0, noPhonetic: 0, phoneticFixed: 0, properNameSkipped: 0,
  };
  const byId = new Map<string, WordEntry>();
  const entries: WordEntry[] = [];

  for (const row of rows) {
    const rawWord = row.word;
    if (typeof rawWord !== 'string' && typeof rawWord !== 'number') {
      diag.emptyRows++;
      continue;
    }
    const { word, isPhrase, posStripped } = cleanWord(typeof rawWord === 'number' ? String(rawWord) : rawWord);
    if (!word) {
      diag.emptyRows++;
      continue;
    }
    if (posStripped) diag.posStripped++;

    const rawPhon = typeof row.phonetic === 'string' ? row.phonetic : undefined;
    const phonetic = normalizePhonetic(rawPhon);
    if (!phonetic) diag.noPhonetic++;
    else if (rawPhon && phonetic !== rawPhon.trim()) diag.phoneticFixed++;

    const def = parseDefinition(typeof row.def === 'string' ? row.def : undefined);
    if (def.properNameSkipped) diag.properNameSkipped++;
    if (!def.defZh) diag.noDef++;

    const entry: WordEntry = { id: word.toLowerCase(), word, deckId, level, isPhrase };
    if (phonetic) entry.phonetic = phonetic;
    if (def.pos) entry.pos = def.pos;
    if (def.defZh) entry.defZh = def.defZh;

    const existing = byId.get(entry.id);
    if (existing) {
      diag.dupDropped++;
      // 同词碰撞（J 级 "right"/"right ad" 两种顺序都会发生）：
      // 在先的没有释义而后来的有 → 用后来的替换
      if (!existing.defZh && entry.defZh) {
        entries[entries.indexOf(existing)] = entry;
        byId.set(entry.id, entry);
      }
      continue;
    }
    byId.set(entry.id, entry);
    entries.push(entry);
  }

  diag.parsed = entries.length;
  return { entries, diag };
}
