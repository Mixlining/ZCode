# Pre-push 失败修复与文件长度检查关闭

## 背景与已确认根因

2026-12-19，用户反馈 `git push` 触发的 pre-push 检查失败，并要求：

1. 解决当前 pre-push 失败；
2. 后续 pre-push 不再报告文件长度超过限制的问题，其他问题继续保持报告。

经对齐，方案收口为直接修改根 `.oxlintrc.json` 配置（而非新增 pre-push 链路包装脚本），同时保持未产出告警的其他配置不变，改动最小且让 `pre-push`、`pnpm lint` 与 CI 规则一致。

### 失败根因（已确认）

`pnpm verify:pre-push` 在 `pnpm run db:schema:check` 阶段的 `pnpm --dir apps/zcode-cli exec tsx ../../scripts/check-sqlite-schema.ts` 失败，报错如下：

```text
X [ERROR] Cannot start service: Host version "0.28.2" does not match binary version "0.25.12"
```

- `apps/zcode-cli/pnpm-workspace.yaml` 使用 `nodeLinker: hoisted`。
- `apps/zcode-cli/pnpm-lock.yaml` 与 `apps/zcode-cli/node_modules/.modules.yaml`（`hoistedLocations`）均只指向 `esbuild@0.28.2` 及顶层 `apps/zcode-cli/node_modules/@esbuild/*@0.28.2`（以及 `vite` 嵌套的 `0.27.7`），不含任何 `0.25.12` 条目。
- 升级残留的孤儿嵌套目录 `apps/zcode-cli/node_modules/esbuild/node_modules/@esbuild/*`（6 个平台目录均为 `0.25.12`）未被 pnpm 清理，Node 解析模块时优先命中该嵌套目录中的 `0.25.12` 二进制，而非顶层 hoisted 的 `0.28.2`。
- 修复方式：移除 `apps/zcode-cli/node_modules/esbuild/node_modules` 并执行 `pnpm --dir apps/zcode-cli install --frozen-lockfile --ignore-scripts`，确认未重建残留目录且工作区干净。修复后，`db:schema:check` 与干净工作区 `pnpm verify:pre-push` 均以退出码 `0` 通过。

## 产品规则与边界

1. **根 `.oxlintrc.json` 全局关闭 `max-lines`**：
   - 在 `overrides` 末尾追加一条 `{ "files": ["**/*"], "rules": { "max-lines": "off" } }`，统一关闭新旧文件的 `eslint(max-lines)`（包含 `error` 与 `warning`）。
   - 保留上方原 `rules` 和上游存量大文件清单不删改，降低后续同步上游 `.oxlintrc.json` 时的合并冲突。
   - `pre-push`、`pnpm lint` 与 CI 共享同一份配置，不再额外维护链路层过滤脚本。
2. **未产生告警的其他行数配置保持不变**：
   - `pnpm architecture:check` 当前全量为 `0` 违规，不修改 `architecture-policy.yaml` 或 `scripts/architecture/*`。
   - `packages/formal-proof/.oxlintrc.json` 独立子包配置当前无超限，保持不变。
3. **测试文件最小短路**：
   - `scripts/test/source-size-policy.test.mjs` 通过编译期常量 `MAX_LINES_POLICY_DISABLED = true` 在测试函数开头早退通过，保留原测试体供上游同步，不改动 `package.json` 的 `test:architecture` 接线。
4. **其他规则与检查保持不变**：
   - Lint 侧所有其他规则（`react-hooks/*`、`unicorn/*`、`eslint/*`、`typescript/*`、`oxc/*`、`no-restricted-imports`、`no-restricted-globals`）以及 `session-control-boundary.mjs`、`check-document-libreoffice.mjs`、`check-document-python.mjs` 继续执行。
   - `docs:stale-phrases:check`、`db:schema:check`、`test:architecture`、`architecture:check`、`check:e2e-remote-targets` 与 `test:engineering:affected --scope push` 保持原样。
   - 历史文档 `spec/pre-push-warning-cleanup.md` 保持不变。

## 验收场景

1. **正路径（esbuild 修复）**：移除 `apps/zcode-cli/node_modules/esbuild/node_modules` 并冻结安装后，`db:schema:check`（8/8 契约 + 双 SQLite 基线）通过，不重建残留目录。
2. **正路径（屏蔽 `max-lines`）**：`pnpm lint` 退出码为 `0`，输出中 `eslint(max-lines)` 诊断数为 `0`，当前仓库保留的 7 条非 `max-lines` warning（3 条 `react-hooks(exhaustive-deps)`、2 条 `eslint(no-unused-private-class-members)`、1 条 `unicorn(no-await-in-promise-methods)`、1 条 `unicorn(no-useless-spread)`）继续完整报告。
3. **正路径（Hooks 与架构门禁不退化）**：`pnpm run test:architecture` 全绿（含短路通过的 `source-size-policy.test.mjs`，以及未放宽的 `react-hooks-lint.test.mjs` 与 `session-control-boundary.test.mjs`），`pnpm architecture:check` 与 `--changed` 均 `0` 违规。
4. **正路径（自身静态洁净）**：`oxlint` 对 `scripts/test/source-size-policy.test.mjs` 0 诊断，`pnpm fmt:check`、`pnpm typecheck`、`git diff --check` 均通过。

## 静态消融与验证结果

### 静态消融记录

- **已移除的冗余**：完整回退先前方案对 `package.json`、`docs/testing/pre-push-hook.md`、`scripts/architecture/index.mjs`、`scripts/architecture/architecture-check.mjs` 的改动，并删除 `scripts/run-pre-push-lint.mjs` 与 `scripts/test/pre-push-lint.test.mjs`。
- **保留项及理由**：
  - `.oxlintrc.json` 末尾追加 `{ "files": ["**/*"], "rules": { "max-lines": "off" } }`（+8 行）：统一在配置层关闭 `max-lines`，同时保留上方原配置与上游存量清单以降低合并冲突。
  - `scripts/test/source-size-policy.test.mjs` 顶部 `MAX_LINES_POLICY_DISABLED = true` 早退守卫（+4 行）：保留原测试体与 `package.json` `test:architecture` 接线，避免删改测试体增加上游同步冲突。
  - 不修改 `architecture-policy.yaml` 和 `packages/formal-proof/.oxlintrc.json`，两者当前均 0 违规。
- **净变更统计**：2 个已跟踪文件（`.oxlintrc.json` +8、`scripts/test/source-size-policy.test.mjs` +4），共 `+12 / -0`；新增本规格文档。无新增依赖、脚本、进程或定时器。

### 验证结果

- `pnpm lint`：退出码 `0`，`Found 7 warnings and 0 errors`（5710 files，0 条 `eslint(max-lines)`；其余 7 条 warning 完整保留：`3` 条 `react-hooks(exhaustive-deps)`、`2` 条 `eslint(no-unused-private-class-members)`、`1` 条 `unicorn(no-await-in-promise-methods)`、`1` 条 `unicorn(no-useless-spread)`），`session-control-boundary` / `check-document-libreoffice` / `check-document-python` 通过。
- `pnpm exec oxlint scripts/test/source-size-policy.test.mjs`：退出码 `0`，`0 warnings, 0 errors`。
- `pnpm typecheck`：退出码 `0`。
- `pnpm fmt:check`：退出码 `0`（10276 files）。
- `pnpm run docs:stale-phrases:check`：退出码 `0`（2376 files）。
- `pnpm run db:schema:check`：退出码 `0`（8/8 契约测试 + 双 SQLite 基线兼容）。
- `pnpm run test:architecture`：退出码 `0`（61 pass / 0 fail / 1 skip，Windows 下既有文件模式用例跳过；`source-size-policy.test.mjs`、`react-hooks-lint.test.mjs`、`session-control-boundary.test.mjs` 均通过）。
- `pnpm run test:engineering-tools`：退出码 `0`（47 pass / 0 fail）。
- `pnpm run architecture:check -- --changed` 与 `pnpm run architecture:check`：均为 `OK`（0 violations / 0 baseline / 0 new）。
- `pnpm run check:e2e-remote-targets`：退出码 `0`（开源树无私有队列，按设计跳过）。
- `git diff --check`：退出码 `0`。
