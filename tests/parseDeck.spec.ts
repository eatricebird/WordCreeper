import { describe, it, expect } from 'vitest';
import { cleanWord, normalizePhonetic, parseDefinition, parseRazRows, type RawRazRow } from '../src/words/parseDeck';

/** NBSP 字面量（源数据词性尾巴的分隔符） */
const NBSP = String.fromCharCode(0xa0);

describe('cleanWord 单词清洗', () => {
  it('剥 NBSP 词性尾巴（ago ad / nothing pro）', () => {
    expect(cleanWord(`ago${NBSP}ad`)).toEqual({ word: 'ago', isPhrase: false, posStripped: true });
    expect(cleanWord(`nothing${NBSP}pro`)).toEqual({ word: 'nothing', isPhrase: false, posStripped: true });
  });

  it('普通空格结尾的 ad/pro 是真短语，不剥（martial art / personal ad）', () => {
    expect(cleanWord('martial art')).toEqual({ word: 'martial art', isPhrase: true, posStripped: false });
    expect(cleanWord('personal ad')).toEqual({ word: 'personal ad', isPhrase: true, posStripped: false });
  });

  it('NBSP 转空格、多空白折叠', () => {
    expect(cleanWord(`ice${NBSP}cream`).word).toBe('ice cream');
    expect(cleanWord('a  b').word).toBe('a b');
  });

  it('短语与连写词的 isPhrase 判定', () => {
    expect(cleanWord('T. rex').isPhrase).toBe(true);
    expect(cleanWord('hot-air balloon').isPhrase).toBe(true);
    expect(cleanWord('x-ray').isPhrase).toBe(false);
    expect(cleanWord('Friday').isPhrase).toBe(false);
  });
});

describe('normalizePhonetic 音标规范化', () => {
  it('ASCII 标点 → IPA 符号', () => {
    expect(normalizePhonetic("['bʊkstɔː]")).toBe('[ˈbʊkstɔː]');
    expect(normalizePhonetic('[si:tbelt]')).toBe('[siːtbelt]');
    expect(normalizePhonetic("[,æpl'sɔːs]")).toBe('[ˌæplˈsɔːs]');
    expect(normalizePhonetic("['ædvəkeɪt；-ət]")).toBe('[ˈædvəkeɪt;-ət]');
  });

  it('[[ 笔误与 (for v.) 词性标签', () => {
    expect(normalizePhonetic('[[kənˌgrætjʊˈleɪʃənz]')).toBe('[kənˌgrætjʊˈleɪʃənz]');
    expect(normalizePhonetic("[(for v.) dɪ'zɜːt; (for n.) 'dezət]")).toBe('[dɪˈzɜːt; ˈdezət]');
  });

  it('空值与干净 IPA', () => {
    expect(normalizePhonetic(undefined)).toBeUndefined();
    expect(normalizePhonetic('')).toBeUndefined();
    expect(normalizePhonetic('-')).toBeUndefined();
    expect(normalizePhonetic('[ˈeɪkɔːn]')).toBe('[ˈeɪkɔːn]');
  });

  it('不误伤儿化/弱读括号标记', () => {
    expect(normalizePhonetic('[kɑː(r)]')).toBe('[kɑː(r)]');
    expect(normalizePhonetic("['mɪt(ə)nz]")).toBe('[ˈmɪt(ə)nz]');
  });
});

describe('parseDefinition 主释义提取', () => {
  it('取首行首个分号段（用户例子）', () => {
    expect(parseDefinition('n. 小汽车；轿车\r\n小汽车')).toEqual({ pos: 'n.', defZh: '小汽车' });
    expect(parseDefinition('adv. 光亮地；明亮地\r\nadj. 明亮的；光线充足的')).toEqual({ pos: 'adv.', defZh: '光亮地' });
  });

  it('组合词性整体保留', () => {
    expect(parseDefinition('vi., vt. & n. 剃（须发）；刮脸')).toEqual({ pos: 'vi., vt. & n.', defZh: '剃' });
    expect(parseDefinition('v. & n. 爱')).toEqual({ pos: 'v. & n.', defZh: '爱' });
  });

  it('去括号注音与变形提示（括号里的 ，/; 不影响切段）', () => {
    expect(parseDefinition('vt. & vi. （swung，swung）（使）摆动；摇摆；转弯；（使）突然转向')).toEqual({ pos: 'vt. & vi.', defZh: '摆动' });
    expect(parseDefinition('vi. （sank or sunk，sunk）沉没；下沉；下降')).toEqual({ pos: 'vi.', defZh: '沉没' });
    expect(parseDefinition('n. （动植物的）生活环境；栖息地')).toEqual({ pos: 'n.', defZh: '生活环境' });
    expect(parseDefinition('（see的过去式）看见')).toEqual({ defZh: '看见' });
  });

  it('同义词并列（；，都是分隔）只取第一个', () => {
    expect(parseDefinition('n. 睡椅，长沙发')).toEqual({ pos: 'n.', defZh: '睡椅' });
    expect(parseDefinition('n. 巧克力蛋糕，核仁巧克力饼')).toEqual({ pos: 'n.', defZh: '巧克力蛋糕' });
    expect(parseDefinition('n. （书刊或纸张的）页，面，张')).toEqual({ pos: 'n.', defZh: '页' });
    expect(parseDefinition('adj. 天真的,幼稚的')).toEqual({ pos: 'adj.', defZh: '天真的' });
  });

  it('专名首行跳行：candy/white 取普通义项；仅专名义项的 bill 保留', () => {
    expect(parseDefinition('n. 坎迪（女名）\r\nn. 糖果\r\n糖果')).toEqual({ pos: 'n.', defZh: '糖果', properNameSkipped: true });
    expect(parseDefinition('n. 怀特（姓）\r\nadj. & n. 白色（的）\r\n白色；白色的')).toEqual({ pos: 'adj. & n.', defZh: '白色', properNameSkipped: true });
    expect(parseDefinition('比尔（男名）')).toEqual({ defZh: '比尔' });
  });

  it('域标签与无词性前缀', () => {
    expect(parseDefinition('n. [植] 橡子')).toEqual({ pos: 'n.', defZh: '橡子' });
    expect(parseDefinition('头盔')).toEqual({ defZh: '头盔' });
    expect(parseDefinition('[油气] 天然气')).toEqual({ defZh: '天然气' });
  });

  it('占位符与空值', () => {
    expect(parseDefinition('-')).toEqual({});
    expect(parseDefinition(undefined)).toEqual({});
  });

  it('ASCII 分号段与尾部标点清理', () => {
    expect(parseDefinition('n. 鲈鱼; 高位')).toEqual({ pos: 'n.', defZh: '鲈鱼' });
    expect(parseDefinition('v. 跑；奔')).toEqual({ pos: 'v.', defZh: '跑' });
  });
});

describe('parseRazRows 整表解析', () => {
  it('垃圾行跳过、大小写不敏感去重、id 小写', () => {
    const rows: RawRazRow[] = [
      { seq: 1, word: 'Friday', phonetic: "['fraɪdeɪ]", def: 'n. 星期五' },
      { seq: 2, word: 'apple', phonetic: '[ˈæpl]', def: 'n. 苹果' },
      { seq: 3, word: 'Apple', phonetic: '[ˈæpl]', def: 'n. 苹果' },
      { seq: '', word: '', phonetic: '', def: '-' },
    ];
    const { entries, diag } = parseRazRows(rows, 'A');
    expect(entries).toHaveLength(2);
    expect(entries[0].id).toBe('friday');
    expect(entries[0].word).toBe('Friday');
    expect(entries[0].level).toBe('A');
    expect(entries[0].deckId).toBe('raz:A');
    expect(diag.emptyRows).toBe(1);
    expect(diag.dupDropped).toBe(1);
    expect(diag.parsed).toBe(2);
  });

  it('right + right ad 碰撞：正序保留有释义的在先条目', () => {
    const { entries } = parseRazRows([
      { seq: 1, word: 'right', def: 'n. 右边' },
      { seq: 2, word: `right${NBSP}ad`, def: '-' },
    ], 'J');
    expect(entries).toHaveLength(1);
    expect(entries[0].defZh).toBe('右边');
  });

  it('right ad 在先、right 在后：无释义条目被有释义的替换', () => {
    const { entries } = parseRazRows([
      { seq: 1, word: `right${NBSP}ad`, def: '-' },
      { seq: 2, word: 'right', def: 'n. 右边' },
    ], 'J');
    expect(entries).toHaveLength(1);
    expect(entries[0].defZh).toBe('右边');
  });

  it('诊断计数：剥词性/音标修复/无释义/专名跳行', () => {
    const { diag } = parseRazRows([
      { seq: 1, word: `ago${NBSP}ad`, phonetic: '', def: '-' },
      { seq: 2, word: 'bookstore', phonetic: "['bʊkstɔː]", def: 'n. 书店' },
      { seq: 3, word: 'candy', phonetic: '[ˈkændi]', def: 'n. 坎迪（女名）\r\nn. 糖果' },
    ], 'D');
    expect(diag.rows).toBe(3);
    expect(diag.parsed).toBe(3);
    expect(diag.posStripped).toBe(1);
    expect(diag.phoneticFixed).toBe(1);
    expect(diag.noPhonetic).toBe(1);
    expect(diag.noDef).toBe(1);
    expect(diag.properNameSkipped).toBe(1);
  });
});
