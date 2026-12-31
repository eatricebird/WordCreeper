# 手动测试（Manual Testing）

- `cases.md` — 累计用例库（稳定 ID，勿改 ID）
- `runs/` — 每次回归测试的填写记录，命名 `<日期>-<主题>.txt`，例：`2026-12-31-phase3复测.txt`
- 自动化单元测试在上级目录 `tests/*.spec.ts`（`npm test` 运行）

流程：验收某阶段 → 从 cases.md 挑用例 → 复制到新 run 文件里填结果 → Claude 读取并处理（修复 NG / 更新 PLAN.md）。
