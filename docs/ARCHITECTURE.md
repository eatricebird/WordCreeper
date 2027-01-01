# 代码架构约定（ARCHITECTURE.md）

> 本文是"架构控制三层防线"的 L1（见根目录 `架构控制计划.md`）：写代码前必读。
> 所有条目**可判定**——AI 或人都能机械地检查"违反/不违反"。
> 依赖方向一节的规则已逐条对照现有 import 关系验证（2027-01-01，S1 梳理）。
> **改架构 = 先改本文 + docs/DECISIONS.md，再动代码。**

## 1. 技术栈（锁定）

| 项 | 值 | 约束 |
|---|---|---|
| 运行形态 | 纯静态站点 + PWA 离线，无后端 | 数据只进 IndexedDB / localStorage |
| 语言/构建 | TypeScript + Vite（`vite.config.ts`，PWA 用 vite-plugin-pwa） | 不加构建链插件需先记 DECISIONS.md |
| 渲染 | three.js（精确版本，见 package.json） | 禁 `^`/`~`；升级 = 决策 |
| 数据 | dexie（IndexedDB） | — |
| 地形噪声 | simplex-noise | — |
| 物理 | 自写体素 AABB（`engine/physics/PlayerPhysics`） | **禁止引入物理引擎**（cannon-es 等） |
| UI | 原生 DOM（`ui/` + `src/ui/styles.css`） | **禁止 React / R3F / 任何 UI 框架** |
| 测试 | Vitest，规格文件放 `tests/*.spec.ts`（不与 src 混放） | — |

**版本纪律**：所有依赖一律精确锁定，任何版本号禁带 `^`/`~`（现状即如此，L2 hook 强制拦截）；three.js 版本见 package.json，升级 = 决策。

新增任何 dependency（含 devDependency、vite/构建链插件）都算架构变更：先记 DECISIONS.md 再改 package.json，默认答案是"不加"。

## 2. 分层与目录职责

```
main.ts        装配层——创建所有对象、把游戏逻辑挂进 Engine hooks、自动存档调度
┌────────────────────────────────────────────┐
│ game/   游戏规则（地形生成、挖掘/放置）      │ 应用层
│ ui/     DOM UI（HUD、面板、触屏按钮）       │
│ store/  存档（RLE 压缩 + Dexie 读写）       │
├────────────────────────────────────────────┤
│ engine/ 引擎（three 渲染、体素、输入、      │ 引擎层
│         物理、音频）——不含任何游戏规则      │
├────────────────────────────────────────────┤
│ words/  词库类型与解析（零内部依赖的叶子）   │ 共享层
└────────────────────────────────────────────┘
scripts/       Node 导入/构建脚本（可 import src/words，见 §3-7）
tests/         Vitest 规格 + manual/ 手动用例
```

各目录职责：

| 路径 | 职责 |
|---|---|
| `src/main.ts` | 唯一装配点：创建 Engine/World/输入/HUD/存档，主循环回调（fixedUpdate/frameRender）全部写在这里 |
| `src/engine/Engine.ts` | 只管循环与渲染骨架：1/120s 固定步长累加器、rAF、context lost/restored、pause/start；通过 hooks 回调暴露给外部，**不知道任何游戏概念** |
| `src/engine/input/` | InputState（统一输入状态）、KeyboardMouse、TouchControls、GestureBlock（手势拦截 + `isTouchDevice()`） |
| `src/engine/voxel/` | World（纯体素数据 + `onBlockChanged` 回调）、VoxelTypes/BlockRegistry（方块定义）、ChunkManager/ChunkMesher（网格化）、Raycast、Atlas |
| `src/engine/render/` | Sky、HandView、BlockHighlight 等纯视觉对象 |
| `src/engine/physics/` | PlayerPhysics：`stepPlayer` 体素 AABB，被 fixedUpdate 调用 |
| `src/engine/audio/` | Sfx：`Sfx.create(audioCtx)` 异步工厂，失败静音降级 |
| `src/game/` | TerrainGen（岛屿生成）、Interact（挖掘/放置/选取规则） |
| `src/ui/` | Hud（准星/快捷栏/进度）、Panels（标题页/覆盖层）；全局样式集中在 `styles.css` |
| `src/store/` | Rle（世界快照编解码）、SaveStore（Dexie 表与读写） |
| `src/words/` | types（WordEntry、RAZ_LEVELS）、parseDeck（词库解析），浏览器与 Node 脚本共用 |
| `scripts/` | 资源解包/图集构建/词库导入，只做 IO；产出 gitignore 目录和 `public/words/` |

## 3. 依赖方向（逐条已验证）

判定原则：**import 箭头只能指向下层**。新增 import 前自问箭头方向。

1. **engine 不得 import** game / ui / store / words / main（现状 0 违例）；engine 唯一外部依赖是 three。
2. **game → engine** 允许；game 不得 import ui / store / main（现状 0 违例）。
3. **ui → engine 仅限 `import type`**（现状：Hud 引 InputState、TouchState 两处）；ui 不得 import game / store / main。UI 与装配层通信走 DOM 自定义事件（如 `game:pause-request`）或构造时传入的共享状态对象（如 `touchState`）。
4. **store → engine 仅限类型**（现状：Rle 引 World 类型）；store 不得 import game / ui / main。
5. **words 零内部依赖**（只 import 自己的 types），任何层可引用。
6. **只有 main.ts 可以 import 一切**；没有任何模块反向 import main。
7. **scripts/ 只允许 import src/words**（Node ≥23.6 原生 TS 类型剥离）；解析逻辑必须放 `src/words/`，脚本内不复制逻辑。

## 4. 运行时关键机制（写相关代码时不得绕开）

- **主循环分工**：物理与 gameplay 计时进 `engine.hooks.fixedUpdate`（dt 恒 1/120）；视角、纯视觉的每帧量进 `frameRender`；手持方块的第二遍绘制在 `postRender`。引擎循环参数（步长、dt 上限 0.1s）只存在于 `Engine.ts`，别处不得自造循环。
- **输入合并**：单一 InputState；键鼠与触屏各自维护状态，每帧在 fixedUpdate 合并，**键鼠优先于摇杆**；增量型输入（lookDelta、placePressed）消费后立即清零。
- **触屏判定**：只用 `GestureBlock.isTouchDevice()`（`navigator.maxTouchPoints > 0`），不信任 UA。
- **音频解锁**：AudioContext 只能在标题页"点击开始"手势里创建/resume；Sfx 通过 `setSfx()` 后注入 HUD/Interact；解码失败静音降级不崩溃。
- **自动存档**：世界脏标记链在 `world.onBlockChanged` 上（挂接前先链起旧回调）；触发用 setInterval + visibilitychange + pagehide——**不能用 fixedUpdate 计时**（rAF 切后台停转）；RLE 结果与玩家指纹 key 做去重缓存。
- **新游戏**：原地重建（`world.data.fill(0)` → `generateIsland` → `chunks.build` → 重挂存档钩子），不刷新页面。
- **引擎回调重建语义**：`chunks.build()` 会重设 `onBlockChanged`，所有链式钩子在每次重建后重挂（见 main.ts `attachSaveHook`）。
- **debug 专属依赖**（eruda 等）用动态 `import()` 且只在 `?debug` 下加载；发版要改 main.ts 的 `VERSION` 字符串（防平板缓存旧代码）。

## 5. 写码规则

- 新文件归属按 §2 的目录职责判定；拿不准 = 该先问/先记决策，而不是新建目录。
- 文件名 PascalCase.ts，目录名小写；新 CSS 进 `src/ui/styles.css`，不引预处理器。
- 仅用作类型时写 `import type`（现状惯例）。
- 注释解释"为什么"（现有代码风格：中文、给决策留出处）。
- 可恢复失败的模式：`try { … } catch { /* 静默继续 */ }` + 一行说明；不可恢复才 alert。
- 生成物目录：`mc_assets_raw/`、`public/assets/mc/`、`public/words/` 只由 scripts/ 产出，**AI 不用编辑工具手写这些目录下的文件**（hook 强制，见架构控制计划 S2）。

## 6. 与 CLAUDE.md 的分工

CLAUDE.md = 工作流程 + 硬约束清单（人读的入口）；本文 = 同一批约束在代码层的展开和判定标准。两处冲突时以 CLAUDE.md 为准并立刻修本文。

## 7. L2 规则数据（arch-rules 块）

本文末尾的 **arch-rules 围栏代码块**（围栏信息串为 `arch-rules`，正文中不重复出现该三反引号序列）是 **L2 hook（`.claude/hooks/arch-guard.mjs`）的规则源**：禁入依赖、受保护/警告目录、版本范围禁令、§3 依赖方向（`layers` + `importAllow`；`:typeOnly` 后缀 = 该层仅允许 type 导入）。

- **改规则改块里**，不用动脚本；hook 每次编辑都是新进程、重新解析，立即生效
- 块是 §1/§3 的数据化镜像，**语义以正文为准**；改正文必须同步改块（`tests/archGuard.spec.mjs` 的基线快照会抓住失配）
- 块损坏（缺失 / 非法 JSON / 字段不全）时 hook 拒绝一切编辑，**唯独放行对本文的编辑**（自愈通道）
- 已知近似：`import type` / `export type` / `import { type X }` 一律按 type-only 认（混合导入可能漏拦，L3 兜底）；方向检查只管层间相对导入，外部依赖归 bannedModules 与 DECISIONS 流程；编辑片段里没有 import/export 关键字时 type-only 从宽判定（层方向仍查）

```arch-rules
{
  "bannedModules": [
    "react", "react-dom", "react-native", "preact", "vue", "svelte", "solid-js",
    "cannon-es", "cannon", "ammo.js", "rapier", "oimo"
  ],
  "bannedScopes": ["@react-three"],
  "blockedDirs": ["mc_assets_raw/", "public/assets/mc/"],
  "warnedDirs": ["public/words/"],
  "codeScanDirs": ["src/", "scripts/"],
  "versionRangeRegex": "\"([^\"]+)\"\\s*:\\s*\"[~^]",
  "layers": {
    "src/engine/": "engine",
    "src/game/": "game",
    "src/ui/": "ui",
    "src/store/": "store",
    "src/words/": "words",
    "src/main.ts": "main",
    "scripts/": "scripts"
  },
  "importAllow": {
    "engine": [],
    "game": ["engine"],
    "ui": ["engine:typeOnly"],
    "store": ["engine:typeOnly"],
    "words": [],
    "main": ["engine", "game", "ui", "store", "words"],
    "scripts": ["words"]
  }
}
```
