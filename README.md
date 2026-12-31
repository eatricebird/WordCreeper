# Minecraft 单词岛

浏览器版 Minecraft 风格体素游戏 + RAZ 分级背单词，给孩子自用，**不发布**。

- 平板触屏优先（Android 为主，iPad 兼顾），电脑键鼠也能玩
- 纯前端静态站点，无后端；后续（阶段 5）做成 PWA，平板"添加到主屏幕"后断网可玩
- 计划与进度：**[docs/PLAN.md](docs/PLAN.md)**（跨会话推进的单一事实来源）；决策日志：[docs/DECISIONS.md](docs/DECISIONS.md)

## 运行方法

### 1. 游戏本体（需要 Node.js ≥ 20，开发机为 Node 24）

```bash
npm install                  # 安装依赖
npm run assets:placeholder   # 生成占位图集（public/assets/world/ 已存在可跳过）
npm run dev                  # 启动开发服务器（或双击 start.bat）
```

- 电脑浏览器：打开 `http://localhost:5173`；加 `?debug` 显示性能 HUD 和页内控制台
- 平板：连同一 WiFi，访问 `http://<电脑IP>:5173`（start.bat 启动时会打印本机 IP 候选）
- 停止服务器：双击 `stop.bat`（或关掉 start.bat 弹出的日志窗口）

其他命令：

```bash
npm test           # Vitest 单元测试（物理/射线/调度等纯函数）
npm run typecheck  # tsc --noEmit
npm run build      # 类型检查 + 生产构建 → dist/
npm run preview    # 本地预览构建产物
```

### 2. 词库 Excel 清洗脚本（可选，需要 Python 3.11+）

```bash
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python convert_raz.py      # 详细版 Excel → 精简版
.venv\Scripts\python analyze_fallback.py # 检查释义缺失情况
```

（游戏运行时由 `scripts/import-raz.mjs` 在 Node 里读取 Excel，不需要 Python；阶段 4 实现。）

## 触屏操作（基岩版风格）

| 操作 | 手势 |
|---|---|
| 移动 | 左下 40% 区域按住拖动（浮动摇杆，推到最远保持半秒 = 疾跑） |
| 转视角 | 其余区域拖动 |
| 挖掘 | 按住（准星对准的方块出现进度环） |
| 放置 | 轻点（放在准星所指位置） |
| 跳跃 / 潜行 | 右下圆钮（1 格台阶自动跳） |
| 换方块 | 底部快捷栏 |

键鼠：点击画面锁定鼠标，WASD/空格/Shift/Ctrl，左键挖、右键放，数字键 1-9 / 滚轮换方块。

## 目录速览

```
docs/            计划、决策日志、MC 安装指南
scripts/         资源管线：占位图集、(阶段3)官方纹理提取、音效转码、RAZ 导入
public/          运行时资源：占位图集(assets/world)、图标(assets/icons)、(阶段4)词库(words)
src/engine/      体素渲染/物理/输入/音频等引擎层
src/game/        地形生成、交互玩法
src/words/       (阶段4) 词库、调度、答题
src/ui/          HUD、标题页、答题卡
tests/           Vitest 单测
start.bat/stop.bat  服务器启停（GBK 编码，勿转存为 UTF-8）
```

## 版权与隐私（重要）

- **Minecraft 官方纹理/音效**（阶段 3 从本机游戏文件提取）与 **RAZ 词库 Excel** 均在 `.gitignore` 中，**不进 git、不随游戏分发**，仅限本机自用
- `public/words/`（生成的词库 JSON）不入库，由 `scripts/import-raz.mjs` 从本机 xlsx 生成

## 备份到远程仓库

```bash
git remote add origin <你的私有仓库地址>
git push -u origin main
```

以后每次同步：`git push`（先 `git pull --rebase` 处理多机编辑）。
