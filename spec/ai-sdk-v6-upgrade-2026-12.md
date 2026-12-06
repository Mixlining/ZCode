# 2026-12 AI SDK v6 最新版本升级

## 背景与目标

本规范记录 2026-12 在 `dev` 分支执行的核心依赖 Vercel AI SDK（v6 同代最新版本）升级、双工作区补丁挂载一致性修复及工程辅助脚本适配：

1. **升级至 AI SDK v6 最新版本**：将 `ai` 及其相关第一方 provider 依赖从当前锁定版本（`ai@6.0.193`、`@ai-sdk/anthropic@3.0.81`、`@ai-sdk/openai@3.0.65`、`@ai-sdk/openai-compatible@2.0.60/2.0.76`）统一精确 pin 至 v6 最新版本（`ai@6.0.343`、`@ai-sdk/anthropic@3.0.146`、`@ai-sdk/openai@3.0.147`、`@ai-sdk/openai-compatible@2.0.96`），不跨入 v7 破坏性升级。
2. **消除多版本重复与关闭已知漏洞**：对齐 `packages/ui` 的 `ai` 版本至 `6.0.343`，删除 `packages/share-ui` 中未使用的 `ai` 声明，使双 lockfile 收敛到单一版本 `ai@6.0.343`、`@ai-sdk/provider@3.0.19`、`@ai-sdk/provider-utils@4.0.69` 与 `@ai-sdk/gateway@3.0.248`（消除升级前 `4.0.23`/`4.0.27`/`4.0.39` 三份重复 `@ai-sdk/provider-utils` 及 `6.0.159`/`6.0.193` 两份重复 `ai`），同时关闭 `@ai-sdk/provider-utils < 4.0.33` 的 `low` 安全 advisory。
3. **重制 `video/*` pnpm patches 并修复双工作区补丁遮蔽**：上游 `@ai-sdk/anthropic@3.0.146` 与 `@ai-sdk/openai-compatible@2.0.96` 在 v6 仍未原生支持 `video/*` 模态输入，须基于新版 `dist/index.js`（注意 `@ai-sdk/anthropic` CJS helper 已由 `import_provider_utils14` 变更为 `import_provider_utils16`）与 `dist/index.mjs` 重制补丁，并在根 `pnpm-workspace.yaml` 与 `apps/zcode-cli/pnpm-workspace.yaml` 同步挂载同一补丁源，彻底消除 `apps/zcode-cli/node_modules/@ai-sdk/*` 对根工作区补丁包的遮蔽。
4. **修复 `scripts/bootstrap-patched-dependencies.mjs` 的 pnpm 11 兼容性缺陷**：pnpm 11 已将 `patchedDependencies` 从根 `package.json` 迁入 `pnpm-workspace.yaml`，旧脚本仍读取 `packageJson.pnpm?.patchedDependencies` 导致 bootstrap 前清理静默失效。改为纯 Node 解析 `pnpm-workspace.yaml` 并保留 `package.json` 兼容兜底。

## 版本变更矩阵

### 直接依赖声明变更

| 包名                        | 作用域            | 变更前                            | 目标      | 备注                                                  |
| --------------------------- | ----------------- | --------------------------------- | --------- | ----------------------------------------------------- |
| `ai`                        | `@zcode/adapters` | `6.0.193`                         | `6.0.343` | 精确 pin                                              |
| `@ai-sdk/anthropic`         | `@zcode/adapters` | `3.0.81`                          | `3.0.146` | 精确 pin + `video/*` patch                            |
| `@ai-sdk/openai`            | `@zcode/adapters` | `^3.0.58`（lock `3.0.65`）        | `3.0.147` | 精确 pin                                              |
| `@ai-sdk/openai-compatible` | `@zcode/adapters` | `^2.0.58`（lock `2.0.60/2.0.76`） | `2.0.96`  | 精确 pin + `video/*` patch                            |
| `ai`                        | `@zcode/ui`       | `^6.0.138`（lock `6.0.159`）      | `6.0.343` | 与 CLI 对齐收敛单版本（仅 `import type`）             |
| `ai`                        | `@zcode/share-ui` | `^6.0.138`                        | 移除      | 经检查 `@zcode/share-ui` 与 `@zcode/web-share` 零引用 |

### 关键传递依赖收敛预期

| 包名                     | 变更前解析版本（根 / CLI）     | 目标收敛版本     | 说明                                                                                         |
| ------------------------ | ------------------------------ | ---------------- | -------------------------------------------------------------------------------------------- |
| `@ai-sdk/provider`       | `3.0.8` / `3.0.10` / `3.0.14`  | `3.0.19`         | 收敛单版本                                                                                   |
| `@ai-sdk/provider-utils` | `4.0.23` / `4.0.27` / `4.0.39` | `4.0.69`         | 收敛单版本，关闭 `<4.0.33` advisory，需更新 `third-party/npm-overrides.json`                 |
| `@ai-sdk/gateway`        | `3.0.96` / `3.0.121`           | `3.0.248`        | 收敛单版本                                                                                   |
| `@opentelemetry/api`     | `^1.9.0`（`ai@6` 传递依赖）    | `^1.9.0`（保留） | 按 `AGENTS.md` 与 `spec/dependency-upgrade-2026-11.md` T5 为已记录传递例外，不新增第一方声明 |

## 补丁所有权与双工作区挂载设计

```text
                根 patches/ 唯一源码所有权
  patches/@ai-sdk__anthropic@3.0.146.patch
  patches/@ai-sdk__openai-compatible@2.0.96.patch
       │                                      │
       │ patches/...                          │ ../../patches/...
       ▼                                      ▼
  root/pnpm-workspace.yaml          apps/zcode-cli/pnpm-workspace.yaml
       │                                      │
       ├─ pnpm install                        ├─ pnpm --dir apps/zcode-cli install
       ▼                                      ▼
  root/node_modules/@ai-sdk/*       apps/zcode-cli/node_modules/@ai-sdk/*
  (均应用同一 video/* patch)        (不再产生未补丁副本遮蔽根包)

  scripts/bootstrap-patched-dependencies.mjs (纯 Node，零三方依赖)
       ├── 主读取：pnpm-workspace.yaml#patchedDependencies
       └── 兼容兜底：package.json#pnpm.patchedDependencies（去重后清理 hoisted 目标）
```

- **唯一补丁源**：两份补丁仅存放在根 `patches/` 目录，不再在 `apps/zcode-cli/` 下维护第二份补丁副本。
- **零第三方依赖约束**：`scripts/bootstrap.mjs` 在 `pnpm install` 尚未完成、`node_modules` 可能为空时运行，因此 `scripts/bootstrap-patched-dependencies.mjs` 严禁 import `yaml` 等第三方包，只允许使用 `node:*` 内置模块按行解析顶层 `patchedDependencies` 块（支持单/双引号 key、无引号 key、注释行与空对象 `patchedDependencies: {}`）。

## 约束与边界

- **本地单提交，不 push、不打 tag**：仅保留单个本地 git commit 交付。
- **允许与禁止的验证范围**：
  - 允许：TS 编译（`tsc`、`@zcode/cli` `esbuild` 生成 `dist/zcode.cjs`）、静态门禁（format、lint、typecheck、Desktop Main `tsc --noEmit`、architecture、docs stale phrases、licenses、pre-push）与非 E2E 单元测试（`@zcode/adapters` 排除 `**/*.e2e.test.ts`、`@zcode/cli` 指定单测、`scripts/test/bootstrap-patched-dependencies.test.mjs`）。
  - 禁止：所有 E2E 测试（`mcp-oauth*.e2e.test.ts`、Desktop E2E、browser-headless E2E）、启动桌面 App、Windows 二进制/安装器/SEA/native-search 打包。
- **受保护版本与硬禁用边界**：
  - 禁止全仓无过滤 `pnpm update -r`；CLI `typescript@^5.9.0`、`@zcode/rpc` TS 5.9、CLI `@types/node@^24.0.0`、`@zcode/contracts` `zod@3`、`@zcode/tui` exact pin、`apps/zcode-cli/packages/debug` Vite 7 等受保护 pin 不得偏移。
  - 保持 `packages/shared/src/env.ts` 所有硬禁用常量不变，不新增任何第一方 `@opentelemetry` 声明。
  - 保留历史设计/计划文档（`docs/plans/2026-08-17-video-input-support-plan.md`、`docs/working-memory/*`）以及 `scripts/test/arms-patch-install-contract.test.mjs` 原样不动；仅更新活跃代码注释 `apps/zcode-cli/packages/adapters/src/model/provider-builtin-tool-compat/compat.ts` 与活跃契约文档 `docs/model-tool-call-stream-commit-boundary.md`。
- **测试失败处置**：若升级后 `@zcode/adapters` 既有单元测试/wire 测试出现任何失败，不得擅自修改测试断言，必须停下排查根因并交回评审决策。

## 上游 v6 行为变化适配

升级至 `@ai-sdk/openai@3.0.147` 与 `@ai-sdk/anthropic@3.0.146` 后，两条既有的 `adapters` 契约暴露出上游 v6 增量变更；保持**不修改既有契约测试断言**原则，均在 `packages/adapters` 唯一边界处完成最小适配：

### 1. OpenAI Responses 非推理模型 `include` 抑制（`@ai-sdk/openai@3.0.147`）

- **所有权**：`apps/zcode-cli/packages/adapters/src/model/model-execution.ts` 的 `withOpenAiResponsesReplayOptions`（`store`、`include` 与 `forceReasoning` 仅在此处写入）。
- **变化与根因**：`@ai-sdk/openai@3.0.147` 扩展了 `getOpenAILanguageModelCapabilities`（将 `gptVersion.major >= 5 && !isGptChatModel` 及 `gpt-6.1-terra` 等纳入 `isReasoningModel`）。当 `store === false && isReasoningModel` 时，SDK 会自动注入 `include: ["reasoning.encrypted_content"]`；而 ZCode 规定 Option Map 未写出 `reasoning` 字段时属于非推理请求（携带 `include` 会导致部分兼容网关或非推理模型报 400）。
- **适配方式**：`withOpenAiResponsesReplayOptions` 按 `optionMaps.apply({}, optionValues)` 求值 `optionFragment.reasoning`：
  - 若存在 `reasoning` 对象（正路径）：保持写入 `include: ["reasoning.encrypted_content"]`；
  - 若不存在 `reasoning`（反路径）：显式写入 `forceReasoning: false`，覆盖 SDK 模型名单猜测，阻止自动补入 `include`，同时保留 `modelCapabilities.systemMessageMode` 原回退逻辑不变。

### 2. Anthropic SSE 末尾无空行 `message_stop` 帧补齐（`@ai-sdk/anthropic@3.0.146`）

- **所有权**：`apps/zcode-cli/packages/adapters/src/model/anthropic-stream-compat.ts` 的 `createAnthropicStreamCompatTransform` `flush()` 边界。
- **变化与根因**：`@ai-sdk/anthropic@3.0.146` 的 `doStream` 仅在收到 `message_stop` 事件时产出 `{ type: "finish", finishReason, usage, providerMetadata }`。部分兼容网关发送 `event: message_stop\ndata: {"type": "message_stop"}\n` 后直接 EOF（缺少终止空行），`flush()` 原先统一按 `separator: ""` 放出残余帧，被下游 `EventSourceParserStream` 丢弃，致使 `finishReason` 退化为 `"other"` 且 `max_tokens` 截断续写不触发。
- **适配方式**：在 `flush()` 写出 EOF 残留帧时调用 `resolveTrailingFrameSeparator(pending)`：
  - **正路径**：仅当 `pending` 含完整可解析 JSON 且 `parsed.type === "message_stop"` 时，按原帧换行风格补齐空行分隔符（`\r\n` 结尾补 `\r\n`、`\n` 结尾补 `\n`、`\r` 结尾补 `\r`，无尾换行按帧内换行符补齐双换行），确保下游发出完整 `finishReason` 与 `usage`。
  - **反路径**：其余非 `message_stop` 尾帧（含现有 `content_block_stop` 尾帧兼容用例）以及 EOF 半截截断 JSON 均保持 `separator: ""` 原样流出，不伪造未闭合响应的 `finish`。

## 正反路径与验收场景

1. **正路径（双工作区安装与补丁一致性）**：
   - `node_modules/@ai-sdk/anthropic` 与 `apps/zcode-cli/node_modules/@ai-sdk/anthropic` 均解析为 `3.0.146`，且 `dist/index.js`（使用 `import_provider_utils16.convertToBase64`）和 `dist/index.mjs` 均包含 `zcode patch: video/*`。
   - `node_modules/@ai-sdk/openai-compatible` 与 `apps/zcode-cli/node_modules/@ai-sdk/openai-compatible` 均解析为 `2.0.96`，且 `dist/index.js` 和 `dist/index.mjs` 均包含 `zcode patch: video/*`。
2. **正路径（依赖收敛与 CLI 构建）**：
   - 根与 CLI `pnpm-lock.yaml` 仅存在单个 `ai@6.0.343` 与单个 `@ai-sdk/provider-utils@4.0.69`。
   - `@zcode/cli` `esbuild` 产物 `dist/zcode.cjs` 通过 Zod v4 单实例校验（`4.6.7`）且内含 `video/*`、`forceReasoning` 与 `message_stop` 兼容逻辑。
3. **正路径（Bootstrap 补丁清理脚本）**：
   - `clearHoistedPatchedDependencyTargets` 能正确解析 `pnpm-workspace.yaml` 中的带引号/无引号 `patchedDependencies` key、跳过注释并在遇到下一顶层 key 时停止，且对传统 `package.json` 兼容兜底并去重。
4. **正路径（v6 行为适配与无断言改动）**：
   - `tests/openai-responses-encrypted-reasoning-wire.test.ts`（含 `gpt-6.1-terra` 在 `reasoningMap: "{}"` 下不发送 `include`）与 `tests/provider-builtin-tool-rounds.test.ts`（含 `server_tool_use` 与 `mcp_tool_use` 下的 `max_tokens` 续写）在零改动既有断言前提下全部通过。
5. **反路径（受保护边界、孤儿清理与截断 SSE）**：
   - 无受保护依赖 pin 发生意外升级；`packages/share-ui` 与 `packages/web-share` 在移除 `ai` 声明后类型检查与构筑不报错；`third-party/npm-overrides.json` 中已过期 `4.0.23`/`4.0.27`/`4.0.39` 条目清理完毕，`node scripts/licenses.mjs check` 通过。
   - `createAnthropicCompatFetch` 在流于非 `message_stop` 帧中途截断 EOF 时不补空行、不伪造 `finish`。
6. **需要人工运行时补验项（按任务边界未执行）**：
   - 桌面端真实启动并与 Anthropic / OpenAI-compatible 网关交互的视频输入与流式工具调用端到端场景、Windows 安装包/SEA 真实产物运行时验证。

## 验证记录与静态消融实验（执行阶段回填）

### 安全漏洞对比（`pnpm audit --prod --json`）

| 口径                                | 升级前基线（`HEAD c27e45a6`） | 升级后 | 变化 |
| ----------------------------------- | ----------------------------: | -----: | ---: |
| 生产依赖总计（`totalDependencies`） |                          1205 |   1199 |   -6 |
| Low advisories                      |                            18 |     17 |   -1 |
| Moderate advisories                 |                           106 |    106 |    0 |
| High advisories                     |                            70 |     70 |    0 |
| Critical advisories                 |                             2 |      2 |    0 |

- 已清零项：`ai` / `@ai-sdk/*` 全链路 Advisories 实例数为 **0**（`@ai-sdk/provider-utils < 4.0.33` `low` advisory 已随收敛至 `4.0.69` 关闭）。
- 移除 `packages/share-ui` 中未使用的 `ai` 声明并对齐 `@zcode/ui` 与 `@zcode/adapters` 后，根 `pnpm install` 净变更 `+19 -185`，`apps/zcode-cli` 净变更 `+19 -139`，双 lockfile 中 `ai@6.0.343`、`@ai-sdk/provider@3.0.19`、`@ai-sdk/provider-utils@4.0.69` 与 `@ai-sdk/gateway@3.0.248` 均已收敛至唯一版本。

### 静态消融实验

- **`apps/zcode-cli/packages/adapters/src/model/model-execution.ts`（`withOpenAiResponsesReplayOptions`）**：消融内联了仅使用一次的临时布尔变量 `hasReasoning`（净减 1 行），直接用 `asRecord(optionFragment.reasoning)` 决定输出 `include: ["reasoning.encrypted_content"]` 或 `forceReasoning: false`。经 `tests/openai-responses-encrypted-reasoning-wire.test.ts` 验证，若去掉 `forceReasoning: false`，`@ai-sdk/openai@3.0.147` 会按 `gpt-6.1-terra` 自动补回 `include` 导致契约失败，故该分支不可省略。
- **`apps/zcode-cli/packages/adapters/src/model/anthropic-stream-compat.ts`（`resolveTrailingFrameSeparator`）**：核对 `model-execution.test.ts` 既有用例（EOF 无分隔符的 `content_block_stop` 不得补换行）与新增正反路径回归测试（单个 `\n` 结尾的完整 `message_stop` 必须补齐空行、半截非 `message_stop` 帧不得补空行），确认 `parsed?.type !== "message_stop"` 守卫与按帧换行风格补齐逻辑均为最小必要实现。
- **`scripts/bootstrap-patched-dependencies.mjs`**：确认纯 Node 解析（zero 3rd-party imports）为 `bootstrap` 安装前运行所必需；保留可选 `packageJsonPath` 兼容兜底以支持既有单测及旧配置；两份 `video/*` 补丁在双 `pnpm-workspace.yaml` 均已收敛至根 `patches/` 唯一源文件。

### 单元测试、编译与静态门禁汇总（最终代码状态复核）

- **双工作区安装与补丁核验**：根 `node_modules/@ai-sdk/*` 与 `apps/zcode-cli/node_modules/@ai-sdk/*` 均解析为 `@ai-sdk/anthropic@3.0.146`（CJS 使用 `import_provider_utils16.convertToBase64`）与 `@ai-sdk/openai-compatible@2.0.96`，且双端 `dist/index.js` / `dist/index.mjs` 均已打上 `video/*` 补丁；CLI `typescript@^5.9.0` 等受保护 pin 无漂移。
- **AI SDK / 模型 / 线协议测试（`@zcode/adapters`）**：
  - 针对性全集 `70` 个测试文件（覆盖 `wire`、`model`、`anthropic`、`openai`、`reasoning`、`runner`、`video`、`provider-builtin-tool-compat` 等，排除与 AI SDK 无关的 `anthropic-request-metadata.test.ts`〔fork 已故意移除 `device_id`〕、`goal-verifier-model-options.test.ts`〔mock `executor`〕与 SQLite 文件清理竞争用例 `session-model-selection-migration.test.ts`）执行 `vitest run`：**`70 passed (70)`，`1067 passed (1067)`**，零修改既有测试断言。
  - 注：适配前曾在 Windows 下尝试全量非 E2E 扫描（`vitest run tests --exclude "**/*.e2e.test.ts"`，结果 `175 passed | 33 failed | 4 skipped`，`3201 passed | 78 failed | 111 skipped`）；其中仅有的两处 AI SDK 相关失败已由本规范「上游 v6 行为变化适配」无改断言修复，其余 31 项均为 fork 硬禁用上游测试（`official-coding-plan-gateway`、`*-telemetry`、`anthropic-request-metadata`）、Windows POSIX 路径/symlink/chmod 假设与 Windows SQLite 并发 `EBUSY`/timeout 既有基线问题，不计作通过。
- **Bootstrap 与 CLI Bundle 编译 / 单测 / 前端构建**：
  - `node --test scripts/test/bootstrap-patched-dependencies.test.mjs`：`4/4 passed`。
  - `pnpm --dir apps/zcode-cli --filter @zcode/adapters build` 与 `pnpm --dir apps/zcode-cli --filter @zcode/cli build` 通过（`dist/zcode.cjs` `29.1mb`，通过 Zod v4 `4.6.7` 单实例校验，实测产物包含 `part.mediaType.startsWith("video/")`、`type: "video_url"`、`forceReasoning: false` 与 `resolveTrailingFrameSeparator`）。
  - `pnpm --dir apps/zcode-cli --filter @zcode/cli exec node --disable-warning=DEP0205 --import tsx --test tests/tui-console.test.ts tests/build.test.mjs`：`19/19 passed`。
  - `pnpm --filter @zcode/web-share build`（Vite 前端构建，`6579 modules transformed`）：通过（验证 `@zcode/share-ui` 移除 `ai` 声明无缺失依赖）。
- **静态门禁**：
  - `pnpm typecheck`、`pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit --pretty false`、`pnpm --dir apps/zcode-cli typecheck`（`45 successful, 45 total`）全部退出码 `0`。
  - `pnpm lint`（`0 errors, 26 warnings`，本次改动文件 0 告警）、`pnpm --dir apps/zcode-cli lint`（`0 errors, 82 warnings, 2 pristine upstream line-count diagnostics`，本次改动文件 0 告警）。
  - `pnpm docs:stale-phrases:check`（`2364 files`）、`pnpm architecture:check --changed`（`violations: 0, baseline: 0, new: 0`）、`pnpm run check:e2e-remote-targets`、`pnpm run db:schema:check`、`pnpm run test:architecture`（`61 pass, 1 skipped` / `62`）与 `node scripts/licenses.mjs notices && node scripts/licenses.mjs check`（`2376` 个实装包）全部通过；`pnpm run test:engineering:affected --scope worktree` 因 lockfile 变更触发全量选择器（`182/182`）按设计跳过并退出码 `0`。
  - 未执行项（符合约束）：所有 E2E 测试（含 `mcp-oauth*.e2e.test.ts`、Desktop E2E、browser-headless E2E）、启动桌面 App、Windows 二进制/安装器/SEA 打包与 `git push` / 打 tag。
