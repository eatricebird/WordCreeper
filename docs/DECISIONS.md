# 决策日志

新会话遇到分歧先查这里；做了新决策（尤其偏离计划的）必须追加。格式：日期 | 决策 | 理由 | 放弃了什么

| 日期 | 决策 | 理由 | 放弃了什么 |
|---|---|---|---|
| 2026-12-31 | 自写 three.js + TS + Vite，不用现成体素引擎底座 | 调研 6 类项目：prismarine-viewer 系绑服务端生态、voxel.js 停更 8 年、Luanti/ClassiCube 语言错位；固定小岛自写约 800–1500 行 | 现成底座的快速起步 |
| 2026-12-31 | Android 平板优先，iPad 兼顾不强求 | 孩子主要用 Android 平板 | iPad 优先体验 |
| 2026-12-31 | 触屏 = 居中准星 + 点按放置/长按挖掘（基岩版 Split controls） | 与 PE 手感一致；PC/触屏共用一套 DDA 拾取 | "点哪打哪"经典模式（可作为"大按钮模式"设置项） |
| 2026-12-31 | 音效双格式 .ogg + .m4a，运行时 `canPlayType` 选 | Android 原生 ogg 零转码损耗；Safari 不支持 Ogg Vorbis | 单格式的简单性 |
| 2026-12-31 | 词库 = deck 集合；RAZ 每级一个内置 deck；支持多个自定义词库 | 用户要求级别多选 + 多个自定义词库 | 单一"当前级别"模型的简单性 |
| 2026-12-31 | 无后端；PWA 离线是正式运行方式（非可选项） | 零运维、断网可玩、数据本地隐私好 | 跨设备同步（将来"家长电脑看进度"才需要后端） |
| 2026-12-31 | 词库 JSON 按需缓存（CacheFirst），不进 SW 预缓存 | 29 级全量约 1.5MB 拖慢首装 | 首次选新级别需联网一次 |
| 2026-12-31 | 固定小岛 128×128×64，不做无限世界 | MVP 范围；1MB 可整体 RLE 存档 | 无限探索（二期可做 .schem 导入） |
| 2026-12-31 | `MeshBasicMaterial + vertexColors`（面明暗 + AO 烘焙进顶点色） | MC 光照本就是烘焙顶点值；零自定义着色器；昼夜只需改 material.color | 动态光照、阴影（MC 原版也没有） |
| 2026-12-31 | 自定义词库在平板浏览器端解析（SheetJS） | 家长直接从文件 App 选 Excel，不用连电脑 | >5MB 大文件需走电脑脚本 |
| 2026-12-31 | `Block` 用 `as const` 对象而非 `const enum` | Vite/esbuild + `isolatedModules` 下 const enum 有坑；对象字面量类型安全且运行时零成本 | `const enum` 的内联优化（无关紧要） |
| 2026-12-31 | 阶段 0 新增 `src/engine/input/GestureBlock.ts`（计划外小文件） | 阶段 0 验收要求"双指不缩放/下拉不刷新/长按无菜单"，需要独立模块装浏览器手势拦截 | 无 |
| 2026-12-31 | **不装 ffmpeg-static**，音效转码脚本用系统 ffmpeg（本机已有 8.0.1 gyan.dev） | npm 的 ffmpeg-static 要从 GitHub 下二进制，本机网络 443 被拦装不上；系统 ffmpeg 反而更稳 | 脚本对无 ffmpeg 环境的开箱即用（本项目只在这台机器跑） |
| 2026-12-31 | 接受 `xlsx@0.18.5` 的 npm audit 高危警告（原型污染/ReDoS） | 该包只在本地解析用户自己的 Excel，不接触不可信输入、无后端；npm registry 版本停更无修复 | 换 exceljs（API 不同，解析器要重写，收益低） |
| 2026-12-31 | start/stop.bat 用 **GBK 编码、无 chcp**；本机 `NoDefaultCurrentDirectoryInExePath=1` | 实测：UTF-8 bat 在中文 cmd 下解析错乱；chcp 65001 会因码页切换破坏字节偏移。本机禁用"从当前目录搜命令"，**cmd 里敲裸名 `stop.bat` 找不到，须用 `.\stop.bat` 或完整路径；资源管理器双击不受影响** | bat 的 UTF-8 跨平台通用性（本项目固定跑在这台中文 Windows 上） |
