# 《Minecraft 单词岛》实施计划

> 本文件是**跨会话推进的单一事实来源**。开始工作前：读进度表 → 从第一个 ☐ 继续完成 → 完成后打 ☑ 写日期 → 更新末尾"下一步"。

## 进度表

| 阶段 | 任务 | 状态 | 完成日期 | 备注 |
|---|---|---|---|---|
| 0 | CLAUDE.md / docs/PLAN.md / docs/DECISIONS.md | ☑ | 2026-12-31 | 持续开发机制就位 |
| 0 | package.json / vite.config.ts / tsconfig.json / .gitignore | ☑ | 2026-12-31 | TS7 需 paths 用相对路径（无 baseUrl） |
| 0 | npm 安装依赖（three 精确锁定 0.188.0） | ☑ | 2026-12-31 | ffmpeg-static 装不上（网络），用系统 ffmpeg 8.0.1 替代，见 DECISIONS.md |
| 0 | index.html（viewport/apple meta + 手势禁用） | ☑ | 2026-12-31 | |
| 0 | src/main.ts / src/engine/Engine.ts / src/engine/input/GestureBlock.ts | ☑ | 2026-12-31 | tsc 通过；build 通过（eruda 有 eval 警告，正常） |
| 0 | src/ui/Panels.ts + styles.css（标题页 + 点击开始） | ☑ | 2026-12-31 | |
| 0 | git init + 初始提交 | ☑ | 2026-12-31 | main 分支 |
| 0 | **验收**：平板访问 http://电脑IP:5173 看到旋转立方体；手势全禁；?debug 出 eruda；Android 返回键=暂停 | ☑ | 2026-12-31 | MuMu 模拟器验收通过（立方体可见、?debug eruda、返回键回标题页）。测试环境备注：MuMu 装在本机，可当 Android 测试机用 |
| 1 | scripts/build-placeholder-atlas.mjs（占位图集 + atlas.json/blocks.json/图标，契约同正式脚本） | ☑ | 2026-12-31 | 18 tiles / 16 defs / icons |
| 1 | src/engine/voxel/{VoxelTypes,BlockRegistry,Atlas}.ts | ☑ | 2026-12-31 | Block 用 as const 对象（DECISIONS.md） |
| 1 | src/engine/voxel/World.ts | ☑ | 2026-12-31 | 含 contains()：边界外不生成面 |
| 1 | src/game/TerrainGen.ts（simplex 岛屿 + 树 + 矿脉） | ☑ | 2026-12-31 | 草/沙滩/3 层土/石/基岩/水/橡树/煤矿铁钻石 |
| 1 | src/engine/voxel/ChunkMesher.ts（面剔除 + 面明暗 + 顶点 AO + sRGB） | ☑ | 2026-12-31 | 0fps AO + 对角线翻转；sRGB pow2.2 |
| 1 | src/engine/voxel/ChunkManager.ts | ☑ | 2026-12-31 | **水改为全世界合并单 mesh**（原每 cell 一片致 calls 221 超预算，合并后 100） |
| 1 | src/engine/render/Sky.ts 初版（背景 + 雾） | ☑ | 2026-12-31 | |
| 1 | **验收**：草顶亮/侧暗/树底 AO；雾化；挖一块邻面正确；calls ≤ 150、60fps | ☑ | 2026-12-31 | MuMu 验收（草顶亮/侧暗/雾 ✓、HUD ✓）；挖除重建由无头浏览器自动化验证 ✓（calls 100、无破面；fps30 为无头软件渲染，真机 GPU 满帧） |
| 2 | src/engine/input/{InputState,KeyboardMouse}.ts | ☑ | 2026-12-31 | 键盘层触屏设备也启用（MuMu 可 WASD）； producers 各自维护状态、main 每帧合并 |
| 2 | src/engine/input/TouchControls.ts（摇杆/视角/点按放/长按挖，多指） | ☑ | 2026-12-31 | Pointer Events；摇杆热区左 35%×下 50%；推顶 0.3s 疾跑 |
| 2 | src/engine/physics/PlayerPhysics.ts（AABB/上步/跳跃） | ☑ | 2026-12-31 | 自动跳改为**探测前方障碍恰好 1 格**（单测抓出原实现贴墙误跳）；简化水中物理防卡底 |
| 2 | src/engine/voxel/Raycast.ts（DDA） | ☑ | 2026-12-31 | Amanatides-Woo；水不可选中；起点在方块内返回法线 0 |
| 2 | src/game/{Player,Interact,GameLoop}.ts | ☑ | 2026-12-31 | Player 并入 PlayerPhysics 类型；Interact 含挖掘进度/放置防卡脸；循环接线在 main.ts（不开独立 GameLoop 文件） |
| 2 | src/engine/render/{BlockHighlight,BreakOverlay}.ts | ☑ | 2026-12-31 | BlockHighlight 线框；**裂纹改用准星下进度环（DOM）**，destroy_stage 贴图留阶段 3 |
| 2 | src/ui/Hud.ts（摇杆/按钮/快捷栏/准星） | ☑ | 2026-12-31 | 9 格快捷栏 + 占位图标；跳跃/潜行/暂停按钮仅触屏显示 |
| 2 | tests/raycast.spec.ts + tests/playerPhysics.spec.ts | ☑ | 2026-12-31 | 11 用例全过（重力/跳高/2 格墙不可越/1 格台阶自动跳/步长一致性/DDA 命中/法线/射程/穿水/起点在方块内） |
| 2 | **验收**：边跑边转；跳 1 格；长按裂纹并碎；点按放置；PC 通；切后台位置不变 | ☑ | 2026-12-31 | MuMu 真机验收通过；无头浏览器预验：第一人称渲染/出生点/快捷栏/准星 ✓ |
| 3 | scripts/extract-mc-assets.mjs（读 jar 解纹理/音效） | ☑ | 2026-12-31 | MC 26.4.1 @ D:\minecraft（HMCL）；纹理从 jar、音效经 assets/indexes/36.json 从 objects 按 hash 提取；28/28 事件成功 |
| 3 | scripts/build-atlas.mjs（染色/叠加/图集/图标） | ☑ | 2026-12-31 | 28 tiles（含 destroy_stage×10 + word_ore 问号标识）；**输出到 public/assets/mc/**（gitignore）防官方纹理入库；草/树叶染色、草侧 overlay 合成 |
| 3 | scripts/convert-sounds.mjs（ogg → ogg+m4a 双格式） | ☑ | 2026-12-31 | 28 事件 234 文件；ffmpeg 用系统 8.0.1 |
| 3 | src/engine/audio/Sfx.ts（Web Audio） | ☑ | 2026-12-31 | canPlayType 选格式；解码失败静音降级；随机音高 ±6% |
| 3 | src/engine/render/Sky.ts 完整（太阳/月亮/云/昼夜） | ☑ | 2026-12-31 | 方形太阳跟随相机 + 云层平移；**月亮暂缺**（26.x 为动画图集）、昼夜推迟 |
| 3 | src/engine/render/HandView.ts（手持方块） | ☑ | 2026-12-31 | 第二场景 clearDepth 叠绘；按面 UV + 面明暗；走路摆动 + 挖掘连挥 |
| 3 | src/ui/Hud.ts 扩展（快捷栏图标） | ☑ | 2026-12-31 | 图标官方(/assets/mc/)优先占位(/assets/icons/)回退；按钮接 ui.button.click |
| 3 | tests/atlas.spec.ts | ☑ | 2026-12-31 | 图集契约 5 用例（尺寸/不重叠/引用完整/方块齐全/png 存在），官方与占位都过 |
| 3 | **验收**：草绿草边/玻璃透明；脚步挖掘声；云飘；手持摆动；静音不报错 | ☑ | 2026-12-31 | 太阳已复看通过（首轮 NG 根因：漏拷 sun.png）；复测 16/17 全过 |
| 4 | scripts/import-raz.mjs（Excel → 每级一个 raz/<level>.json + index.json） | ☑ | 2026-12-31 | 只导入 AA–G；经 Node 原生类型剥离直接 import 解析器（不复制逻辑）；级别文件紧凑 JSON；打印诊断并清理多余级别文件 |
| 4 | src/words/types.ts + parseDeck.ts（共享解析器） | ☑ | 2026-12-31 | AA–G 3,723 词；释义=首行首段（去括号/域标签/专名跳行）；NBSP 词性尾巴剥离（30 处）；音标 ASCII→IPA（80 处）；RazLevel 用 `(typeof X)[number]` 推导 |
| 4 | src/words/WordBank.ts + DeckImport.ts（deck 注册/多选/自定义导入导出） | ☐ | | |
| 4 | src/words/Scheduler.ts（Leitner/SM-2 + 行为评分推断） | ☐ | | |
| 4 | src/words/{Tts,OreQuizTrigger,Quiz}.ts + 每日礼盒/放置计数触发 | ☐ | | 设计定稿 2027-01-01：矿触发（煤1/铁2/钻3 连答）、放置每 10 块 1 题、礼盒 5 词保底、新词先学后测、词砖奖励、断粮不弹题 |
| 4 | src/store/{SaveStore,Rle}.ts（存档：Dexie 单槽 + 世界 RLE + 自动保存 + 标题页新游戏/载入） | ☑ | 2027-01-01 | 用户要求插入在单词功能前；新游戏/无档首启随机种子；真实岛屿 RLE 41.8KB；rle.spec 10 例。**MuMu 验收 P4-01～07 全 PASS**（2027-01-01）；验收中修复：新游戏直进漏 worldRegistry/handView（改为复用 enterWorld）、生成期逐块回调风暴（world.onBlockChanged 先清）、ChunkManager 重复 build 材质泄漏 |
| 4 | src/store/{Emitter,SettingsStore,ProgressStore}.ts | ☐ | | 随单词系统实现（SaveStore/Rle 已提前完成） |
| 4 | src/ui/{QuizCard,LetterTiles}.ts + Panels 扩展（词库/进度/设置页） | ☐ | | 设置页含触发参数：煤/铁/钻连答题数、放置阈值、礼盒词数及各自开关 |
| 4 | tests/{parseDeck,scheduler,wordBank,rle,importRaz}.spec.ts | ☐ | | parseDeck/importRaz/rle 完成（全套 55 例过）；scheduler/wordBank 未做 |
| 4 | **验收**：多选词库只出选中级别词；自定义 Excel 导入；挖矿/放置/礼盒出题正常、TTS 磨耳朵、面板正常；重开保留 | ☐ | | |
| 6 | 生存-lite：挖掉的方块掉落进背包（矿/木/土…；答对词掉词砖） | ☐ | | 执行顺序在阶段 5 之前（一页总览路线注，2027-01-01 家长决策） |
| 6 | 生存-lite：背包计数 + 放置消耗库存；词砖成建材可上墙 | ☐ | | |
| 6 | **验收**：挖煤攒煤、盖房花料、词砖上墙；存档含背包 | ☐ | | |
| 5 | vite-plugin-pwa + manifest + SW 按需缓存词库 | ☐ | | |
| 5 | Panels 安装引导 + 离线指示；SaveStore 导出/导入；性能模式 | ☐ | | |
| 5 | **验收**：飞行模式从主屏幕启动可完整游玩；导出→清数据→导入恢复 | ☐ | | |

---

## 1. 目标与需求

给自家孩子的浏览器版"像 MC 的体素世界 + RAZ 单词系统"。**Android 平板优先，iPad 兼顾**；MVP 先"能走能挖像 Minecraft"，单词系统第二步。画面/玩法与官方 Minecraft 重合度越高越好。

## 2. 一页总览

| 阶段 | 产出 | 验收一句话 | 会话数 |
|---|---|---|---|
| 0 脚手架 | Vite+TS+three 空场景，平板局域网可访问 | 平板看到旋转立方体，浏览器手势全禁 | 1 |
| 1 体素渲染 | 128×128×64 固定小岛、图集、面剔除、MC 明暗+AO | 草顶亮/侧面暗/角落有 AO，60fps | 3–4 |
| 2 控制与物理 | 第一人称、摇杆/键鼠、AABB 物理、DDA 挖/放、裂纹、线框 | 平板上走、跳、挖、放都顺手，PC 同样可玩 | 4–5 |
| 3 MC 氛围 | 官方纹理/音效管线、天空云、手持方块、快捷栏 | 第一眼"这就是 MC"，有脚步/挖掘声 | 3–4 |
| 4 单词系统 | 词库多选 + 自定义词库导入、调度器、矿/放置/礼盒触发、答题卡、词砖、TTS、家长面板 | 挖矿/盖房/开礼盒都出选中级别词汇的题；自定义 Excel 能导入 | 6–7 |
| 6 生存-lite | 挖掉落进背包、放置消耗库存、词砖成建材 | 挖煤能攒煤、盖房要花料、词砖可上墙 | 1–2 |
| 5 PWA 与打磨 | SW 离线缓存 + manifest、存档导出/导入、性能模式 | 平板断网后从主屏幕启动仍能玩 | 2 |

> 执行顺序（2027-01-01 家长决策）：阶段 4 单词 → **阶段 6 生存-lite** → 阶段 5 PWA → 完整生存（生命/饥饿/合成/生物，按孩子兴趣逐个加，不设里程碑）。

## 3. 技术栈

| 包 | 版本 | 用途 | 备注 |
|---|---|---|---|
| `three` | **0.188.0 精确锁定** | 渲染 | 禁止 `^` |
| `simplex-noise` | 4.0.3 | 地形噪声 | 带 seed |
| `dexie` | 4.4.7 | IndexedDB | 存档/进度/自定义词库 |
| `vite-plugin-pwa` | 最新稳定 | SW + manifest | 阶段 5 |
| `vite` | 8.4.6 | 构建 | 冲突退回 `vite@7` |
| `typescript` | 7.1.2（冲突退 ~5.9） | 类型 | |
| `vitest` | 5.1.2 | 单测 | 只测纯函数 |
| `pngjs` | 7.0.0 | 图集拼装 | 纯 JS |
| `adm-zip` | 0.7.2 | 读 jar | |
| `ffmpeg-static` | 5.3.0 | 音效转码 | 下载慢可 winget 装 ffmpeg，脚本读 `FFMPEG` 环境变量 |
| `xlsx` | 0.18.5 | 读 Excel | RAZ 导入 + 自定义词库共用 |
| `eruda` | 3.4.3 | 页内控制台 | `?debug` 动态 import，备用 |

**不引入**：React/R3F、cannon-es。

## 4. 运行架构

无后端。开发期 `npm run dev` + 平板连 `http://电脑IP:5173`；**正式运行 = `npm run build` → PWA，平板"添加到主屏幕"断网可玩**。`file://` 直接打开会跨域失败，必须 HTTP。

## 5. 平板触屏方案（Android 优先）

**默认操控**：居中准星 + 右侧"点按=放置（<200ms 未拖动）、长按=挖掘（200ms 定时器触发）"；左下虚拟摇杆（热区左 35% × 下 50%，死区 0.15，推顶 0.3s 疾跑）；跳跃按住持续跳；潜行点按切换；多指 `Map<pointerId, Role>` 可边跑边转；灵敏度 0.0045 rad/px，俯仰 ±89°。

**布局**：摇杆左下（120/56px）、跳跃右下 76px、潜行 64px、快捷栏底部 9×48px、准星 16px、破坏进度准星下方 24px；竖屏提示旋转。

**手势禁用**：meta `user-scalable=no viewport-fit=cover` + apple 元信息；CSS `touch-action:none; overscroll-behavior:none; user-select:none; -webkit-touch-callout:none; height:100dvh`；JS `touchmove(passive:false)/gesturestart/gesturechange/dblclick/contextmenu` 全 preventDefault；"点击开始"内 `audioCtx.resume()` → `requestFullscreen()` → `wakeLock`（全 try/catch）；监听 `resize + visualViewport.resize`。

**平台差异**：Android 原生 ogg / iPad 需 m4a；Android 调试 `chrome://inspect` 为主；Android 返回键 `popstate` 拦截为暂停；Safari UA 伪装 → 只信 `maxTouchPoints`；iPad IndexedDB 7 天不访问可能被清 → 导出/导入兜底。

**性能预算**：`min(dpr,2)`；draw call ≤ 150（16³ cell 一个 mesh）；三角形 ≤ 400k；单 cell 重建 ≤ 5ms；每帧零分配；`?debug` 显示 renderer.info + FPS。

## 6. 关键实现要点

### 体素渲染（阶段 1）
- `World`：`Uint8Array`，index = `x + z*sx + y*sx*sz`，越界 → Air，`set` 发 `blockChanged`
- `ChunkMesher`：面剔除（邻居透明才出面）+ 面明暗（顶 1.0 / 底 0.5 / Z 0.8 / X 0.6）+ 顶点 AO（0fps 算法，系数 [0.45,0.65,0.85,1.0]，`ao[0]+ao[3] > ao[1]+ao[2]` 翻转对角线）+ **sRGB 修正 `pow(shade, 2.2)`** → 不透明/透明两份 geometry
- 图集：256×256，UV 半像素内缩 `0.5/256` 防渗色；`NearestFilter`、`generateMipmaps=false`、`SRGBColorSpace`
- 地形：simplex 高度图 + 径向衰减；海平面 14；草/3 层土/石/y=0 基岩；橡树；矿脉

### 控制/物理（阶段 2）
- MC 常量：AABB 0.6×1.8（潜行 1.5）、眼高 1.62、步行 4.317、疾跑 5.612、潜行 1.295、跳跃初速 8.4（≈1.25 格）、重力 32、上步 0.6
- 徒手硬度：草 0.6s、土 0.75、沙/砾 0.75、木 1.2、叶 0.3、玻璃 0.5、石 1.5、矿 2.0、基岩 ∞
- DDA（Amanatides-Woo）距离 ≤ 5；高亮线框 1.002 放大；裂纹 `destroy_stage_0..9`

### MC 氛围（阶段 3）
- 纹理管线：jar `textures/block/*.png` → 裁首帧（water_still 16×512）→ 染色（grass_top `#91BD59`、leaves `#77AB2F`、water `#3F76E4`）→ overlay 合成（grass_side）→ 图集 + blocks.json + 32×32 等距图标
- 音效：`block.{stone,grass,gravel,sand,wood,glass}.hit/break/place/step`、`ui.click`、`entity.experience_orb.pickup`、`entity.player.levelup`、`block.note_block.bass`；挖掘每 0.25s hit；双格式输出
- Sky：太阳/月亮 quad、clouds.png y=128 半透明平面平移、10 分钟昼夜；HandView：第二 Scene `autoClear=false + clearDepth()`

### 单词系统（阶段 4，触发设计 2027-01-01 定稿）
- **Deck 模型**：`raz:<LEVEL>` 内置（**第一阶段 8 个 AA–G**，源表共 29 个）+ `custom:<uuid>` 用户多个；`activeDeckIds` 多选，空 = 纯 MC 模式不出题；调度器只看并集
- `WordEntry`（已实现，见 `src/words/types.ts`）: `{ id(小写词), word, deckId, level?, phonetic?, pos?, defZh?, isPhrase }`；Excel 清洗规则详见第 8 节
- 调度：aa–D 用 3 盒 Leitner（间隔 0/2/7 天）；E+ 用简化 SM-2；自定义词库按词长粗分（≤4 字母 Leitner）；评分行为推断：首答对 <4s=2、重试对=1、错/看答案=0；每日新词 ≤10、复习 ≤20
- **学/测流程**：新词先学后测——词卡模式（大字单词 + TTS 读两遍 + 音标 + 中文释义，跟读无判定，点"我会了"）→ **紧接一题听音选词送分题**（刚学完必答对，建立赢的手感）；到期复习词直接测；答错两次自动展示答案 + 朗读放行，该词降回低盒
- **触发（矿种决定题数与奖励浓度，不决定考哪个词——内容永远归调度器）**：
  - 挖到**煤矿 → 连答 1 词**；**铁矿 → 2 词**；**钻石矿 → 3 词**（挂 Interact 挖碎回调，无需生成器）
  - **放置计数**：每放置 10 个方块弹 1 题（节奏式，可预期不打扰）
  - **每日出生点礼盒**：每天首次进世界刷礼盒，打开 = 5 词 + 小奖（不依赖任何行为的保底）
  - **断粮兜底**：孩子只盖房不挖矿时不弹题不打扰，到期复习词攒着，下次触发时连答里优先出
  - **以上数目全是家长面板设置项**（行 49 设置页 / SettingsStore，默认值如上）：连答题数各 0–5（0=该矿不出题）、放置阈值 5–50 可整体关闭、礼盒词数 1–10 可关闭
- **奖励**：答对 1 词 = 1 块**词砖**（可放置特殊方块，词汇量可视化）；连答额外给字母方块；钻石大奖另给稀有装饰块；答对 juice = 方块碎 + 经验音 + 字母粒子。矿本身照常是资源（生存-lite 后进背包，答题奖励是叠加加成不是交换）
- 题型：**全部听音选词**（2027-01-01 用户选 B：不做图/emoji）；短语（isPhrase）只出现在理解题不进拼写
- TTS：`speechSynthesis` `lang='en-US'`，`voiceschanged` 监听，onerror 降级显示文本；**磨耳朵**：放置/切快捷栏时读方块英文名
- 答题卡：≥64px 大按钮；答错灰掉该选项重试；**答题时物理暂停、触摸层禁用**
- `WordOre` 方块（已注册）MVP 不生成，留作以后"每日挑战方块"复用

### PWA（阶段 5）
`vite-plugin-pwa` `registerType:'autoUpdate'`；预缓存 `**/*.{js,css,png,json,m4a,ogg}`；`raz/*.json` 走运行时 CacheFirst（勾选过的级别才缓存）；manifest `display:standalone, orientation:landscape, theme_color:#78a7ff`；`controllerchange` 提示刷新；`beforeinstallprompt` 安装横幅。

### 存档（Dexie，已实现 2026-12-31）
单槽 `saves` 表（id='main'，库 `mc-word-island`）：**世界整块 RLE 快照**（实测 ~40KB，生成器以后改动不影响旧档）+ 种子 + 玩家位置/视角/快捷栏。触发：30s `setInterval`（**不能**用 fixedUpdate 计时——切后台 rAF 停转）+ `visibilitychange` + `pagehide` + 暂停时；世界脏才重压缩，玩家微动按 key 去重，写中合并。标题页「载入进度/新游戏」双按钮（新游戏 confirm 后原地重建、随机种子；无档首启也随机）。恢复位置先过 `isBlockedAt` 卡方块检查，被堵则回出生点。SaveStore 错误全吞只 warn。导出/导入 JSON 仍留阶段 5；将来背包 → `player.inventory`（version:2）、单词进度/设置/自定义词库 → `version(2)` 加表。

## 7. 项目结构

```
├─ index.html / vite.config.ts / tsconfig.json / package.json / .gitignore
├─ CLAUDE.md / docs/{PLAN,DECISIONS}.md
├─ scripts/{extract-mc-assets,build-atlas,build-placeholder-atlas,convert-sounds,import-raz}.mjs
├─ mc_assets_raw/（git 忽略）
├─ public/{assets/mc/（忽略）, assets/icons/, words/（词库 JSON 已入库）, manifest.webmanifest}
├─ src/
│  ├─ main.ts
│  ├─ engine/
│  │  ├─ Engine.ts
│  │  ├─ input/{InputState,KeyboardMouse,TouchControls,GestureBlock}.ts
│  │  ├─ voxel/{VoxelTypes,BlockRegistry,Atlas,World,ChunkMesher,Raycast,ChunkManager}.ts
│  │  ├─ physics/PlayerPhysics.ts
│  │  ├─ audio/Sfx.ts
│  │  └─ render/{Sky,BlockHighlight,BreakOverlay,HandView}.ts
│  ├─ game/{Game,Player,TerrainGen,Interact,GameLoop}.ts
│  ├─ words/{types,parseDeck,WordBank,DeckImport,Scheduler,OreQuizTrigger,Quiz,Tts}.ts
│  ├─ store/{Emitter,SettingsStore,ProgressStore,SaveStore}.ts
│  └─ ui/{Hud,QuizCard,LetterTiles,Panels,styles.css}
└─ tests/…
```

核心契约（`Block` 用 `as const` 对象，`isolatedModules` 安全）：

```ts
export const Block = { Air: 0, Grass: 1, Dirt: 2, Stone: 3, Cobblestone: 4, Sand: 5, Gravel: 6,
  OakLog: 7, OakLeaves: 8, OakPlanks: 9, Glass: 10, Bedrock: 11, CoalOre: 12, IronOre: 13,
  DiamondOre: 14, Water: 15, WordOre: 16 } as const;
export type Block = typeof Block[keyof typeof Block];

interface BlockDef { id: Block; name: string; textures: { top; side; bottom }; solid: boolean;
  transparent: boolean; hardness: number; sound: SoundGroup }

raycastVoxel(w, o, d, maxDist): { x,y,z,nx,ny,nz } | null
stepPlayer(p: PlayerState, input: MoveInput, yaw: number, w: World, dt: number): void
interface InputState { move:{x,y}; lookDelta:{x,y}; jump; sneak; sprint; digHeld; placePressed; hotbar; pausePressed }
type Grade = 0|1|2
interface WordState { id; level?; box: 0|1|2|3; interval; ease; reps; lapses; dueAt; lastGrade? }
interface Scheduler { apply(s, g, now): WordState; due(list, now): WordState[] }
```

## 8. Excel 数据（2026-12-31 实测修正，导入已实现）

`【45】RAZ所有级别单词_精简版.xlsx`（965KB，根目录，gitignore）：31 sheet = 29 级别（`AA,A,…,Z1,Z2`）+ 2 个汇总 sheet（`词汇表汇总` 是级别索引被当成词、`AA-Z2词汇表去重` 无级别列，均跳过）。列 `序号|单词|音标|课本释义`，第 1 行合并标题、第 2 行表头、数据第 3 行起。全 29 级 13,444 词（去重后 6,464，同词跨级释义字节一致）；**第一阶段只导入 AA–G：3,723 词**。

- **缺释义只有 6.8%（918 个），不是 54%**：根目录 `convert_raz.py`（详细版→精简版）已把词典释义兜底烘焙进精简版。`-` 的词 `defZh` 缺省，答题降级听音选词。**详细版不在本机，也不需要。**
- **脏词尾巴 = NBSP（U+00A0）分隔的 `ad`(150)/`pro`(5)**，共 155 处；普通空格短语（739 个）不受影响。全表剥离后仅 1 处碰撞（J 级 right/right ad，保留有释义者，不在 AA–G 内）。
- **释义规则（用户决策"尽量简单"）**：每词只留一个主释义 = 首行首个分号/顿号段（`；，,` 都切，同义词并列只取第一个）；剥 `词性.` 前缀（白名单）与 `[域]` 标签（含 `（美）[电影] 电影`、`农家，[农工] 农舍` 两种变体）、去括号注音（`（swung，swung）（使）摆动`→摆动）、首行专名义项跳行（`candy` 取糖果不取坎迪）。AA–G 专名跳行 4 处。
- **音标规范化**：ASCII `'` `:` `,` → IPA `ˈ ː ˌ`（全表 448/43/61 处）；`(for v.)` 注音标签剥（4 处）；`(r)` 儿化/`(ə)` 弱读**保留**；`[[` 笔误修复。AA–G 共修复 80 处。
- 垃圾行：AA 末尾 2 行无词（P 级第 411 行同类，未导入）。导入脚本打印逐级诊断：词数/无释义/短语/剥词性/音标修复/专名跳行/去重/空行。

## 9. 验证方案

- **开发**：PC `ipconfig` 记 IPv4 → `npm run dev` → 防火墙放行专用网络 → Android USB 调试 + `chrome://inspect`（主调试）；iPad `?debug` eruda（回归）
- **每阶段 smoke test** 见进度表各行"验收"
- **单测（Vitest）**：raycast（命中/法线/截断/起点在方块内）、playerPhysics（上步 0.6 可 0.7 不可、跳高 1.25、步长一致性、不穿墙）、rle（往返）、importRaz/parseDeck（别名/归一化/词性剥离/释义拆分/去重/诊断）、scheduler（盒迁移/间隔/队列/调度器选择）、wordBank（并集去重/空选/级联删除）、atlas（UV 越界/尺寸/重名）

## 10. 风险速查

音频手势/Ogg（高）→ 开始解锁 + 双格式 + 静音降级；IndexedDB 被清（高）→ 自动存档 + 导出导入 + 主屏幕；Pointer Lock 不可靠（高）→ 触屏方案 + maxTouchPoints；Android 返回手势（中）→ popstate 拦截；WebGL 上下文丢失（中）→ preventDefault + 遮罩 + 恢复；低端 Android 性能（中）→ 性能模式；MC/RAZ 版权（中）→ 资源与词库全 gitignore、不推公开仓库；Vite8/TS7 过新（低）→ 退 vite@7 / ts@5.9；范围蔓延（低）→ 合成/生物/无限世界不进 MVP。

---

## 下一步

阶段 4 行 45：WordBank.ts + DeckImport.ts（deck 注册/多选/自定义导入导出）→ Scheduler.ts（行 46）；词库 JSON 已生成（public/words/raz/，AA–G 共 3,723 词）。
