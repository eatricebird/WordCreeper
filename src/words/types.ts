/**
 * 单词系统共享类型（PLAN.md 阶段 4）。本模块是叶子：不 import 任何东西，
 * 可被 Node 原生类型剥离（scripts/import-raz.mjs）和浏览器端共同使用。
 */

/** 内置 RAZ 级别。第一阶段只收录 AA–G；源 xlsx 共 29 级（AA…Z2），放开时按序追加 */
export const RAZ_LEVELS = ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export type RazLevel = (typeof RAZ_LEVELS)[number];

export interface WordEntry {
  /** 小写词（含短语），deck 内唯一；跨 deck 并集按它去重 */
  id: string;
  /** 显示形式，保留源大小写（Friday / GPS） */
  word: string;
  /** 'raz:<LEVEL>' | 'custom:<uuid>' */
  deckId: string;
  /** 所属 RAZ 级别，仅内置 deck 有 */
  level?: string;
  /** 规范化后的 [IPA]；源缺失时无 */
  phonetic?: string;
  /** 首义项词性，如 'n.' / 'vt. & vi.'；源无词性前缀时无 */
  pos?: string;
  /** 唯一主释义（首行首段，用户要求"尽量简单"）；源为 - 时无 → 答题降级听音选词 */
  defZh?: string;
  /** 含空格的短语 → 跳过字母块拼写题 */
  isPhrase: boolean;
}

/** public/words/raz/<level>.json 的结构（import-raz.mjs 输出契约） */
export interface RazLevelFile {
  level: RazLevel;
  deckId: string;
  words: WordEntry[];
}

export interface RazIndexEntry {
  level: RazLevel;
  deckId: string;
  /** 相对 public/words/ 的文件路径，如 raz/AA.json */
  file: string;
  count: number;
  /** 有 defZh 的词数 */
  withDef: number;
  /** 短语数 */
  phrases: number;
}

/** public/words/raz/index.json 的结构 */
export interface RazIndex {
  version: 1;
  total: number;
  levels: RazIndexEntry[];
}
