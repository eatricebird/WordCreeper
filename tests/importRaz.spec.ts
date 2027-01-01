import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAZ_LEVELS, type RazIndex, type RazLevelFile } from '../src/words/types';

/**
 * RAZ 词库输出契约（scripts/import-raz.mjs 产出，public/words/ gitignore）。
 * 词库 JSON 不进 git：fresh clone 没跑导入脚本时整组跳过。
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const razDir = join(ROOT, 'public', 'words', 'raz');
const hasIndex = existsSync(join(razDir, 'index.json'));

if (!hasIndex) {
  console.warn('[importRaz] public/words/raz/ 不存在——先跑 node scripts/import-raz.mjs');
}

// 首跑实测值（源 xlsx 变更时用脚本打印的统计同步更新）
const EXPECTED: Record<string, { words: number; noDef: number; phrases: number }> = {
  AA: { words: 432, noDef: 10, phrases: 0 },
  A: { words: 494, noDef: 7, phrases: 5 },
  B: { words: 476, noDef: 11, phrases: 12 },
  C: { words: 491, noDef: 11, phrases: 14 },
  D: { words: 463, noDef: 27, phrases: 25 },
  E: { words: 454, noDef: 27, phrases: 18 },
  F: { words: 461, noDef: 24, phrases: 20 },
  G: { words: 452, noDef: 17, phrases: 14 },
};

const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(razDir, p), 'utf8')) as T;

describe.skipIf(!hasIndex)('RAZ 词库输出契约', () => {
  const index = hasIndex ? readJson<RazIndex>('index.json') : null;
  const files = new Map<string, RazLevelFile>(
    RAZ_LEVELS.map((l) => [l, readJson<RazLevelFile>(`${l}.json`)]),
  );

  it('index: version=1、级别顺序与 RAZ_LEVELS 一致、total 等于各级之和', () => {
    expect(index!.version).toBe(1);
    expect(index!.levels.map((e) => e.level)).toEqual([...RAZ_LEVELS]);
    expect(index!.total).toBe(index!.levels.reduce((s, e) => s + e.count, 0));
  });

  it('每级文件：level/deckId 正确、count 与 words 长度一致、与 index 对账', () => {
    for (const level of RAZ_LEVELS) {
      const f = files.get(level)!;
      expect(f.level).toBe(level);
      expect(f.deckId).toBe(`raz:${level}`);
      expect(f.words.length).toBe(EXPECTED[level].words);
      const idx = index!.levels.find((e) => e.level === level)!;
      expect(idx.count).toBe(f.words.length);
      expect(idx.file).toBe(`raz/${level}.json`);
    }
  });

  it('AA–G 回归计数（无释义/短语与首跑一致）', () => {
    let total = 0;
    let withDef = 0;
    let phrases = 0;
    for (const level of RAZ_LEVELS) {
      const words = files.get(level)!.words;
      const exp = EXPECTED[level];
      expect(words.length, `${level} 词数`).toBe(exp.words);
      expect(words.filter((w) => !w.defZh).length, `${level} 无释义`).toBe(exp.noDef);
      expect(words.filter((w) => w.isPhrase).length, `${level} 短语`).toBe(exp.phrases);
      total += words.length;
      withDef += words.filter((w) => w.defZh).length;
      phrases += words.filter((w) => w.isPhrase).length;
    }
    expect(index!.total).toBe(total);
    expect(index!.levels.every((e) => e.withDef === files.get(e.level)!.words.filter((w) => w.defZh).length)).toBe(true);
    expect(withDef).toBe(3589);
    expect(phrases).toBe(Object.values(EXPECTED).reduce((s, e) => s + e.phrases, 0));
  });

  it('id 唯一且全小写、word 非空且不含 NBSP、无残留词性尾巴', () => {
    const nbsp = new RegExp('[' + String.fromCharCode(0xa0, 0x202f, 0x2007) + ']');
    for (const level of RAZ_LEVELS) {
      const seen = new Set<string>();
      for (const w of files.get(level)!.words) {
        expect(w.id, `${level} ${w.word}`).toBe(w.id.toLowerCase());
        expect(seen.has(w.id), `${level} id 重复: ${w.id}`).toBe(false);
        seen.add(w.id);
        expect(w.word.trim().length).toBeGreaterThan(0);
        expect(w.word, `${level} ${w.word} 含 NBSP`).not.toMatch(nbsp);
        expect(w.word, `${level} ${w.word} 残留词性尾巴`).not.toMatch(new RegExp(`${nbsp.source}(?:ad|pro)$`));
      }
    }
  });

  it('音标规范化：[] 包裹、无 ASCII 引号/冒号/逗号/全角分号、无 (for 标签', () => {
    for (const level of RAZ_LEVELS) {
      for (const w of files.get(level)!.words) {
        if (w.phonetic === undefined) continue;
        expect(w.phonetic, `${level} ${w.word}`).toMatch(/^\[.*\]$/);
        expect(w.phonetic, `${level} ${w.word}`).not.toMatch(/[':,；]|\(for |\[\[/);
      }
    }
  });

  it('释义干净：非空、无换行/NBSP/括号/分隔标点', () => {
    const nbsp = new RegExp('[' + String.fromCharCode(0xa0, 0x202f, 0x2007) + ']');
    for (const level of RAZ_LEVELS) {
      for (const w of files.get(level)!.words) {
        if (w.defZh === undefined) continue;
        expect(w.defZh.length, `${level} ${w.word}`).toBeGreaterThan(0);
        expect(w.defZh, `${level} ${w.word} 换行`).not.toMatch(/[\r\n]/);
        expect(w.defZh, `${level} ${w.word} NBSP`).not.toMatch(nbsp);
        expect(w.defZh, `${level} ${w.word} 括号`).not.toMatch(/[（）()[\]]/);
        expect(w.defZh, `${level} ${w.word} 分隔标点`).not.toMatch(/[；;，,]/);
        expect(w.defZh, `${level} ${w.word} 尾部标点`).not.toMatch(/[；。，;,、.]$/);
      }
    }
  });

  it('词性要么缺省、要么是白名单组合（可含 & 与 ,）', () => {
    const ok = /^(?:(?:interj|adj|adv|abbr|prep|pron|num|phr|conj|aux|det|symb|art|vt|vi|int|n|v)\.)(?:\s*(?:&|,)\s*(?:interj|adj|adv|abbr|prep|pron|num|phr|conj|aux|det|symb|art|vt|vi|int|n|v)\.)*$/;
    for (const level of RAZ_LEVELS) {
      for (const w of files.get(level)!.words) {
        if (w.pos !== undefined) expect(w.pos, `${level} ${w.word}`).toMatch(ok);
      }
    }
  });

  it('抽查词条内容（car/candy/swing/backcover/bright/desert）', () => {
    const aa = files.get('AA')!.words;
    const b = files.get('B')!.words;
    const byId = (ws: RazLevelFile['words'], id: string) => ws.find((w) => w.id === id)!;
    expect(byId(aa, 'car').defZh).toBe('小汽车');
    expect(byId(aa, 'candy').defZh).toBe('糖果');
    expect(byId(aa, 'swing')).toMatchObject({ pos: 'vt. & vi.', defZh: '摆动' });
    expect(byId(aa, 'backcover').defZh).toBeUndefined();
    expect(byId(aa, 'bookstore').phonetic).toBe('[ˈbʊkstɔː]');
    expect(byId(b, 'bright')).toMatchObject({ pos: 'adv.', defZh: '光亮地' });
    expect(byId(b, 'desert').phonetic).toBe('[dɪˈzɜːt; ˈdezət]');
  });
});
