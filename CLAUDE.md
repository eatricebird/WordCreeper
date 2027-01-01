# Minecraft 单词岛

浏览器版 Minecraft 风格体素世界 + RAZ 背单词游戏。给自家孩子玩，**不发布**。

## 开始工作前（必读）

架构约定全文（自动内联）：@docs/ARCHITECTURE.md

1. 读 `docs/PLAN.md` —— 完整实施计划 + 进度表。**从进度表第一个未完成项（☐）继续**，完成一项打 ☑ 并写日期。
2. 需要拍板时先查 `docs/DECISIONS.md` —— 已有决策不要重新讨论；做了新决策（尤其是偏离计划的）必须追加进去。
3. 更新 PLAN.md 末尾的"下一步"（永远保持只有一行，指向当前/下一个任务）。
4. 上面内联的架构约定是**会话启动时的快照**：本会话中 `docs/ARCHITECTURE.md` 若被修改过，改 `src/` 前必须用 Read 重读一次。

## 硬约束（不要违反）

- **Android 平板优先**，iPad 兼顾但不强求；通用方案优先，必须二选一时选 Android
- **无后端**：纯静态站点 + PWA 离线；数据全在 IndexedDB / localStorage
- **不引入 React / R3F**；不引入 cannon-es 等物理引擎（自写体素 AABB）；UI 用原生 DOM
- **three.js 精确锁定版本**（见 package.json，禁止 `^`），升级需记录到 DECISIONS.md
- **MC 官方资源与词库 xlsx 源表不进 git**：`mc_assets_raw/`、`public/assets/mc/`、`*.xlsx` 已在 .gitignore；**生成的词库 JSON（`public/words/`）已入库且可随仓库 push**（用户 2027-01-01 决策：词表属事实数据，非版权表达）
- **git commit / push 必须用户明确要求才执行**——不要每次改动自动提交或推送；用户说"提交"才 commit，说"推送/push"才 push
- 唯一远端 github.com/eatricebird/WordCreeper（公开）：源码与词库 JSON 可推送；**MC 官方资源与 xlsx 永不入库**，推送前扫一眼本次提交不含这两类
- 触屏检测只用 `navigator.maxTouchPoints > 0`，不信任 UA（iPad Safari 会伪装成 Mac）
- 物理固定步长（1/120 累加器，dt 上限 0.1s），渲染走 rAF
- 音频必须在用户手势（"点击开始"）后解锁；`decodeAudioData` 失败要静音降级不崩溃

## 收尾流程（每个工作阶段结束）

1. 跑 PLAN.md 里该阶段的 smoke test（Android 平板必过，iPad 回归）
2. **架构核查**：本阶段改过 `src/` → 用 arch-review agent（定义在 `.claude/agents/arch-review.md`）审查本次 diff；发现的问题当场修，或记入 PLAN.md 待办
3. 更新 PLAN.md 进度表（☑ + 日期）和"下一步"
4. 有新决策 → 追加 DECISIONS.md
5. 新增/修改的手动测试项 → 同步进 `tests/manual/cases.md`（稳定 ID）；每次验收结果存 `tests/manual/runs/<日期>-<主题>.txt`
6. **commit / push 只在用户明确要求时做**（信息格式 `phase-N: 简述`）

## 常用命令

```bash
npm run dev        # 开发服务器（LAN 可访问，平板连 http://<电脑IP>:5173）
npm run build      # 类型检查 + 构建
npm test           # Vitest
npm run typecheck  # 仅 tsc --noEmit
```

**启停服务器给平板测试**：双击 `start.bat`（新窗口显示日志并打印可用 IP）/ `stop.bat`（按端口杀进程）。注意：本机 `NoDefaultCurrentDirectoryInExePath=1`，在 cmd 里须敲 `.\stop.bat`（裸名找不到）；bat 文件必须是 **GBK 编码**（这台机器中文 cmd 解析 UTF-8 bat 会错乱，见 DECISIONS.md）。
