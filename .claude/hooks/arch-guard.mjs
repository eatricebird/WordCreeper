#!/usr/bin/env node
/**
 * arch-guard —— 架构守卫 hook（架构控制计划 S2 建立、S6 改为文档驱动）
 *
 * 规则源：docs/ARCHITECTURE.md 末尾的 ```arch-rules JSON 块——改规则改文档，不改本脚本。
 * 触发：PreToolUse（Edit / Write / NotebookEdit），配置在 .claude/settings.json。
 * 输入：stdin JSON（tool_name、tool_input.file_path / new_string|content|new_source）。
 * 拦截：deny → stderr 原因 + exit 2（阻断，原因反馈给 Claude）；warn → stdout JSON（allow + reason）+ exit 0。
 * 失效设计：规则块解析失败 → 拒绝一切编辑，唯独放行对 docs/ARCHITECTURE.md 的编辑（自愈通道）。
 * 已知近似（详见 ARCHITECTURE.md §7）：type-only 判定从宽；方向检查只管层间相对导入；
 * 片段里没有 import/export 关键字时 type-only 从宽（层方向仍查）。
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RULES_DOC_REL = 'docs/ARCHITECTURE.md';
const FOOTER =
  '规则源与依据：docs/ARCHITECTURE.md（arch-rules 块 + 正文）。调整规则 → 改该文档的块；机制说明 → 根目录/架构控制计划.md。';

// ══════════ 规则加载（进程启动一次；hook 每次编辑都是新进程 = 每次都读最新文档）══════════

/** 从 ARCHITECTURE.md 全文解析 arch-rules 块；缺块 / 坏 JSON / 字段不全 → null。
 *  正则锚定行首（m 标志）：防止正文行文里出现的三反引号序列被误当围栏。 */
export function parseRules(docText) {
  const m = /^```arch-rules[^\n]*\r?\n([\s\S]*?)```/m.exec(String(docText ?? ''));
  if (!m) return null;
  let o;
  try {
    o = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const ok =
    o && typeof o === 'object' &&
    ['bannedModules', 'bannedScopes', 'blockedDirs', 'warnedDirs', 'codeScanDirs'].every((k) => Array.isArray(o[k])) &&
    typeof o.versionRangeRegex === 'string' &&
    o.layers instanceof Object && !Array.isArray(o.layers) &&
    o.importAllow instanceof Object && !Array.isArray(o.importAllow);
  return ok ? o : null;
}

function loadRules() {
  try {
    return parseRules(readFileSync(resolve(ROOT, RULES_DOC_REL), 'utf8'));
  } catch {
    return null;
  }
}
const RULES = loadRules();

// ══════════ 路径与 import 解析 ══════════

const CODE_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

/** 相对项目根的路径（正斜杠）；项目外返回 null（不管） */
function toRel(filePath) {
  if (!filePath) return null;
  const abs = isAbsolute(filePath) ? filePath : resolve(process.cwd(), String(filePath));
  const rel = relative(ROOT, abs).replace(/\\/g, '/');
  return rel.startsWith('../') || rel === '' ? null : rel;
}

/** 收集 import 规格 {spec, typeOnly}；require / 动态 import 一律 typeOnly=false */
export function collectImports(text) {
  const t = String(text ?? '');
  const canJudgeType = /\b(?:import|export)\b/.test(t); // 片段无关键字 → type-only 从宽
  const out = [];
  let m;
  const fromRe = /\bfrom\s*['"]([^'"]+)['"]/g;
  while ((m = fromRe.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 400), m.index);
    const head = before.slice(Math.max(before.lastIndexOf('import'), before.lastIndexOf('export')));
    out.push({ spec: m[1], typeOnly: !canJudgeType ? true : /\btype\b/.test(head) });
  }
  const reqRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = reqRe.exec(t))) out.push({ spec: m[1], typeOnly: false });
  const dynRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = dynRe.exec(t))) out.push({ spec: m[1], typeOnly: false });
  return out;
}

/** 规则路径 → 层名（最长前缀优先；目录键前缀匹配，文件键全等） */
function layerOf(rel, layers) {
  let best = null;
  for (const [prefix, layer] of Object.entries(layers)) {
    const hit = prefix.endsWith('/') ? rel.startsWith(prefix) : rel === prefix;
    if (hit && (!best || prefix.length > best[0].length)) best = [prefix, layer];
  }
  return best ? best[1] : null;
}

/** 目标层（无扩展名时推断 .ts/.tsx/.js/.mjs） */
function layerOfTarget(target, layers) {
  let l = layerOf(target, layers);
  if (l) return l;
  for (const ext of ['.ts', '.tsx', '.js', '.mjs']) {
    l = layerOf(target + ext, layers);
    if (l) return l;
  }
  return null;
}

/** 'src/game/x.ts' + '../engine/voxel/World' → 'src/engine/voxel/World' */
function resolveRelative(fromRel, spec) {
  const base = fromRel.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') base.pop();
    else base.push(seg);
  }
  return base.join('/');
}

/** ["engine", "engine:typeOnly"] → [{layer:'engine',typeOnly:false}, ...] */
function parseAllow(list) {
  return list.map((s) => {
    const typeOnly = s.endsWith(':typeOnly');
    return { layer: typeOnly ? s.slice(0, -':typeOnly'.length) : s, typeOnly };
  });
}

/** 层间依赖方向违规（§3 数据化）。返回 [{spec, fromLayer, toLayer, target}] */
export function findDirectionViolations(rel, text, rules) {
  const fromLayer = layerOf(rel, rules.layers);
  if (!fromLayer) return [];
  const allow = parseAllow(rules.importAllow[fromLayer] ?? []);
  const bad = [];
  for (const imp of collectImports(text)) {
    if (!/^[.]/.test(imp.spec)) continue; // 只管相对导入（层间方向）；外部依赖另查 banned
    const target = resolveRelative(rel, imp.spec);
    const toLayer = layerOfTarget(target, rules.layers);
    if (!toLayer || toLayer === fromLayer) continue;
    const a = allow.find((x) => x.layer === toLayer);
    if (!a || (a.typeOnly && !imp.typeOnly)) {
      bad.push({ spec: imp.spec, fromLayer, toLayer, target });
    }
  }
  return bad;
}

/** 禁入依赖命中（bare specifier） */
export function findBannedImports(text, rules) {
  const banned = new Set(rules.bannedModules);
  const scopes = rules.bannedScopes;
  const hits = new Set();
  for (const { spec } of collectImports(text)) {
    if (/^[./#]/.test(spec)) continue;
    const seg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    if (banned.has(seg) || scopes.some((sc) => seg.startsWith(sc))) hits.add(seg);
  }
  return [...hits];
}

// ══════════ 判定 ══════════

export function checkEditWithRules(rules, toolName, filePath, text) {
  if (!['Edit', 'Write', 'NotebookEdit'].includes(toolName)) return { verdict: 'allow' };
  const rel = toRel(filePath);
  if (!rel) return { verdict: 'allow' };
  const lower = rel.toLowerCase();

  // 规则源损坏：只放行文档自身（自愈通道），其余一律拒绝。
  // lower 已转小写，常量也要转（RULES_DOC_REL 保留真实大小写供 readFileSync 用）
  if (!rules) {
    if (lower === RULES_DOC_REL.toLowerCase()) return { verdict: 'allow' };
    return {
      verdict: 'deny',
      message:
        '规则源损坏：无法从 docs/ARCHITECTURE.md 解析 arch-rules 块（缺失 / 非法 JSON / 字段不全）。修复该块后自动恢复；对文档自身的编辑不受影响。',
    };
  }

  if (rules.blockedDirs.some((d) => lower.startsWith(String(d).toLowerCase()))) {
    return {
      verdict: 'deny',
      message: `${rel} 是脚本产物目录（内容只由 scripts/ 生成，gitignore 保护）。要改内容 → 改对应脚本后重跑，不要手写文件。`,
    };
  }
  if (rules.warnedDirs.some((d) => lower.startsWith(String(d).toLowerCase()))) {
    return {
      verdict: 'warn',
      message: `${rel} 是 import-raz.mjs 的生成物，手改会在下次导入被覆盖。要改词库 → 改 src/words/parseDeck.ts 或源 xlsx 后重跑脚本。`,
    };
  }

  const body = String(text ?? '');
  if (lower === 'package.json' && body) {
    const m = body.match(new RegExp(rules.versionRangeRegex));
    if (m) {
      return {
        verdict: 'deny',
        message: `package.json 中 "${m[1]}" 用了版本范围符（^ 或 ~）。本项目全部依赖精确锁定；任何依赖变更须先记 docs/DECISIONS.md。`,
      };
    }
  }

  if (rules.codeScanDirs.some((d) => lower.startsWith(String(d).toLowerCase())) && CODE_EXT.test(lower) && body) {
    const hits = findBannedImports(body, rules);
    if (hits.length) {
      return {
        verdict: 'deny',
        message: `${rel} 引入了禁入依赖：${hits.join('、')}。UI 用原生 DOM、物理自写体素 AABB，不引 UI 框架/物理引擎。`,
      };
    }
    const dirs = findDirectionViolations(rel, body, rules);
    if (dirs.length) {
      const d = dirs[0];
      return {
        verdict: 'deny',
        message: `${rel}（${d.fromLayer} 层）import 了 ${d.target}（${d.toLayer} 层）：违反依赖方向。允许的方向与 typeOnly 豁免见 docs/ARCHITECTURE.md §3 及其 arch-rules 块的 importAllow。`,
      };
    }
  }
  return { verdict: 'allow' };
}

/** hook 入口用的便捷封装（规则取进程启动时加载的磁盘最新版） */
export const checkEdit = (toolName, filePath, text) => checkEditWithRules(RULES, toolName, filePath, text);

// ══════════ hook 协议 ══════════

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.exit(0); // 输入不是 JSON：放行，别因格式问题卡死编辑
  }
  const inp = payload.tool_input ?? {};
  const filePath = inp.file_path ?? inp.notebook_path ?? '';
  const text = inp.new_string ?? inp.content ?? inp.new_source ?? '';
  const r = checkEdit(payload.tool_name ?? '', filePath, String(text));

  if (r.verdict === 'deny') {
    console.error(`[arch-guard] 拒绝：${r.message}\n${FOOTER}`);
    process.exit(2);
  }
  if (r.verdict === 'warn') {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
          permissionDecisionReason: `[arch-guard] 警告：${r.message}`,
        },
      }),
    );
    console.error(`[arch-guard] 警告：${r.message}`);
    process.exit(0);
  }
  process.exit(0);
}

// 仅作为脚本直接运行时才读 stdin（被测试 import 时不执行）
const invokedAsScript = (() => {
  try {
    return (
      process.argv[1] &&
      pathToFileURL(realpathSync(process.argv[1])).href ===
        pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href
    );
  } catch {
    return false;
  }
})();
if (invokedAsScript) await main();
