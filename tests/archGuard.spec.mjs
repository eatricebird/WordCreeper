/**
 * arch-guard 回归（架构控制计划 S2 建立 / S6 改为文档驱动）。
 * 用 .mjs：守卫是零依赖 Node 脚本，不值得进 tsc 类型检查范围。
 * 规则源 = docs/ARCHITECTURE.md 的 arch-rules 块；本文件的基线快照守护"改正文必须同步改块"。
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  checkEdit,
  checkEditWithRules,
  parseRules,
  findBannedImports,
  findDirectionViolations,
} from '../.claude/hooks/arch-guard.mjs';

const rules = parseRules(readFileSync('docs/ARCHITECTURE.md', 'utf8'));
const edit = (file_path, new_string) => checkEdit('Edit', file_path, new_string);

describe('S6-1 规则块：可解析、基线快照、坏块行为、文档驱动', () => {
  it('arch-rules 块可解析且等于基线快照（改规则 = 改块 + 改这里）', () => {
    expect(rules, 'arch-rules 块解析失败').not.toBeNull();
    expect(rules).toEqual({
      bannedModules: [
        'react', 'react-dom', 'react-native', 'preact', 'vue', 'svelte', 'solid-js',
        'cannon-es', 'cannon', 'ammo.js', 'rapier', 'oimo',
      ],
      bannedScopes: ['@react-three'],
      blockedDirs: ['mc_assets_raw/', 'public/assets/mc/'],
      warnedDirs: ['public/words/'],
      codeScanDirs: ['src/', 'scripts/'],
      versionRangeRegex: '"([^"]+)"\\s*:\\s*"[~^]',
      layers: {
        'src/engine/': 'engine',
        'src/game/': 'game',
        'src/ui/': 'ui',
        'src/store/': 'store',
        'src/words/': 'words',
        'src/main.ts': 'main',
        'scripts/': 'scripts',
      },
      importAllow: {
        engine: [],
        game: ['engine'],
        ui: ['engine:typeOnly'],
        store: ['engine:typeOnly'],
        words: [],
        main: ['engine', 'game', 'ui', 'store', 'words'],
        scripts: ['words'],
      },
    });
  });
  it('坏块返回 null：缺块 / 坏 JSON / 字段不全', () => {
    expect(parseRules('正文里没有围栏')).toBeNull();
    expect(parseRules('```arch-rules\n{oops}\n```')).toBeNull();
    expect(parseRules('```arch-rules\n{"bannedModules": []}\n```')).toBeNull();
  });
  it('正文中行内出现的三反引号序列不会被误当围栏（S6 实施时踩过的坑）', () => {
    const prose = '说明：某 ` ```arch-rules ` 字样出现在行内。\n\n```arch-rules\n{"bannedModules":["x"],"bannedScopes":[],"blockedDirs":[],"warnedDirs":[],"codeScanDirs":[],"versionRangeRegex":"x","layers":{},"importAllow":{}}\n```\n';
    const r = parseRules(prose);
    expect(r).not.toBeNull();
    expect(r.bannedModules).toEqual(['x']);
  });
  it('文档驱动：改块不改脚本，行为即变（S6 验收的自动化形态）', () => {
    const mutated = structuredClone(rules);
    mutated.bannedModules.push('left-pad');
    expect(checkEditWithRules(rules, 'Edit', 'src/a.ts', "import L from 'left-pad';").verdict).toBe('allow');
    expect(checkEditWithRules(mutated, 'Edit', 'src/a.ts', "import L from 'left-pad';").verdict).toBe('deny');
  });
  it('规则源损坏：拒绝普通编辑，放行文档自身（自愈通道）', () => {
    expect(checkEditWithRules(null, 'Edit', 'src/a.ts', 'x').verdict).toBe('deny');
    expect(checkEditWithRules(null, 'Edit', 'D:\\work\\minecraft_word\\docs\\ARCHITECTURE.md', 'x').verdict).toBe('allow');
  });
});

describe('S2-1 禁入依赖（src/、scripts/ 的代码文件）', () => {
  it('react / @react-three / cannon-es / 动态 import 都 deny', () => {
    expect(edit('src/ui/x.ts', `import { useState } from 'react';`).verdict).toBe('deny');
    expect(edit('src/engine/x.ts', `import { Canvas } from '@react-three/fiber';`).verdict).toBe('deny');
    expect(edit('scripts/x.mjs', `const C = require('cannon-es');`).verdict).toBe('deny');
    expect(edit('src/x.ts', `const R = await import('rapier');`).verdict).toBe('deny');
  });
  it('message 指明文件与包名', () => {
    const r = edit('src/ui/x.ts', `import React from 'react';\nimport D from 'react-dom';`);
    expect(r.message).toContain('react');
  });
  it('three / 相对路径 / 普通字符串 / 非代码后缀不误伤', () => {
    expect(edit('src/x.ts', `import * as THREE from 'three';`).verdict).toBe('allow');
    expect(edit('src/x.ts', `import { x } from './reactHelpers';`).verdict).toBe('allow');
    expect(edit('src/x.ts', `const s = 'vue 是个框架';`).verdict).toBe('allow');
    expect(edit('src/notes.md', `from 'react'`).verdict).toBe('allow');
  });
  it('src/、scripts/ 之外的代码文件不查禁入与方向', () => {
    expect(edit('tests/x.ts', `import { a } from 'react';`).verdict).toBe('allow');
  });
});

describe('S2-2 package.json 版本锁', () => {
  const pkg = 'D:\\work\\minecraft_word\\package.json';
  it('^ 和 ~ 都 deny，且指明是哪个依赖', () => {
    const r1 = checkEdit('Edit', pkg, `"three": "^0.189.0",`);
    expect(r1.verdict).toBe('deny');
    expect(r1.message).toContain('three');
    expect(checkEdit('Edit', pkg, `"vite": "~8.5.0",`).verdict).toBe('deny');
  });
  it('精确版本与非 package.json 放行', () => {
    expect(checkEdit('Edit', pkg, `"three": "0.189.0",`).verdict).toBe('allow');
    expect(edit('src/x.ts', `"key": "^1.0.0"`).verdict).toBe('allow');
  });
});

describe('S2-3 受保护目录', () => {
  it('mc_assets_raw/、public/assets/mc/ 一律 deny（Write/NotebookEdit 同样拦）', () => {
    expect(edit('mc_assets_raw/blocks/stone.png', '').verdict).toBe('deny');
    expect(edit('D:\\work\\minecraft_word\\public\\assets\\mc\\atlas.png', '').verdict).toBe('deny');
    expect(checkEdit('Write', 'public/assets/mc/sfx/dig.ogg', 'binary').verdict).toBe('deny');
    expect(checkEdit('NotebookEdit', 'public/assets/mc/x.ipynb', 'x').verdict).toBe('deny');
  });
  it('public/words/ 只 warn 不 deny', () => {
    expect(edit('public/words/raz/aa.json', '{"a":1}').verdict).toBe('warn');
  });
  it('项目外与非编辑工具放行', () => {
    expect(edit('D:\\elsewhere\\x.ts', `import R from 'react';`).verdict).toBe('allow');
    expect(checkEdit('Bash', 'D:\\work\\minecraft_word\\src\\x.ts', 'y').verdict).toBe('allow');
  });
});

describe('S6-2 依赖方向（§3 数据化）', () => {
  it('下行允许：game→engine、main→任意、scripts→words', () => {
    expect(edit('src/game/x.ts', `import { generateIsland } from '../engine/voxel/World';`).verdict).toBe('allow');
    expect(edit('src/main.ts', `import { Hud } from './ui/Hud';`).verdict).toBe('allow');
    expect(edit('scripts/x.mjs', `import { parseDeck } from '../src/words/parseDeck.ts';`).verdict).toBe('allow');
  });
  it('上行/越层拒绝：engine→game/ui/store/words', () => {
    expect(edit('src/engine/x.ts', `import { T } from '../game/TerrainGen';`).verdict).toBe('deny');
    expect(edit('src/engine/physics/x.ts', `import { H } from '../../ui/Hud';`).verdict).toBe('deny');
    expect(edit('src/engine/x.ts', `import { r } from '../store/Rle';`).verdict).toBe('deny');
    expect(edit('src/engine/x.ts', `import { w } from '../words/types';`).verdict).toBe('deny');
  });
  it('typeOnly 豁免：ui/store 引 engine 仅限 import type', () => {
    expect(edit('src/ui/x.ts', `import type { InputState } from '../engine/input/InputState';`).verdict).toBe('allow');
    expect(edit('src/ui/x.ts', `import { InputState } from '../engine/input/InputState';`).verdict).toBe('deny');
    expect(edit('src/store/x.ts', `import type { World } from '../engine/voxel/World';`).verdict).toBe('allow');
    expect(edit('src/store/x.ts', `import { World } from '../engine/voxel/World';`).verdict).toBe('deny');
  });
  it('同层与未知层不受方向限制', () => {
    expect(edit('src/engine/physics/x.ts', `import { World } from '../voxel/World';`).verdict).toBe('allow');
    expect(edit('tests/x.ts', `import { R } from '../src/ui/Hud';`).verdict).toBe('allow');
  });
  it('片段无 import/export 关键字时 type-only 从宽（层方向仍查）', () => {
    expect(edit('src/ui/x.ts', `} from '../engine/input/InputState';`).verdict).toBe('allow');
    expect(edit('src/engine/x.ts', `} from '../game/TerrainGen';`).verdict).toBe('deny');
  });
});

describe('验收：现有代码零误报', () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });

  it('src/ 与 scripts/ 全量扫描：无禁入 import、无方向违规', () => {
    const files = [...walk('src'), ...walk('scripts')].filter((f) => /\.(ts|mjs|js)$/.test(f));
    const banned = files.filter((f) => findBannedImports(readFileSync(f, 'utf8'), rules).length);
    expect(banned, `禁入误报：${banned.join(', ')}`).toEqual([]);
    const dirs = files.filter(
      (f) => findDirectionViolations(f.replace(/\\/g, '/'), readFileSync(f, 'utf8'), rules).length,
    );
    expect(dirs, `方向违规：${dirs.join(', ')}`).toEqual([]);
  });

  it('package.json 现状无 ^/~', () => {
    expect(/"[^"]+"\s*:\s*"[~^]/.test(readFileSync('package.json', 'utf8'))).toBe(false);
  });
});
