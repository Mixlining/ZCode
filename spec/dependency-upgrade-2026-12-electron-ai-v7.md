# 2026-12 Electron 44.13.3、AI SDK v7 及工作区依赖升级

## 背景

本规范记录 2026-12 在 `upgrade_electron_ai_dependencies` 分支执行的依赖升级与跨大版本适配方案，按 3 个独立本地提交交付（不 push、不打 tag）：

1. **Commit 1（工具链、Electron 44.13.3、Desktop 及共享依赖升级）**：
   - 将 Desktop 的 `electron` 从 `44.12.1` 升级至 v44 分支最新 `44.13.3`（Chromium `152.0.7977.169` 与 Electron ABI `149` 保持不变，内置 Node 升至 `24.24.0`），同步 `electron-to-chromium` (`1.5.501` → `1.5.513`)、`@electron/rebuild>node-abi` (`4.40.0` → `4.45.0`) 与全仓 Node pin（`mise.toml`、`.nvmrc`、CLI `.nvmrc`/`.node-version`、`engines.node`、`third-party/runtime/sources.json` 及 `node-24.24.0-LICENSE.txt`）。
   - 同步升级 Desktop 及共享运行时/构建依赖，包含已批准的低成本跨大版本：`undici@8.14.1`、`@electron/asar@4.3.4`、`@puppeteer/browsers@3.3.3`、`dotenv@18.0.10`、`pkijs@4.0.1` + `asn1js@4.1.0`、`tsup@9.0.0` + `esbuild@0.28.2`、`@hono/node-server@2.1.13` + `@hono/node-ws@1.3.2` + `hono@4.13.27`、以及 MCP `2.6.0`（`@modelcontextprotocol/{client,core,server}@2.6.0`、`ext-apps@2.2.0`、`sdk@1.32.3`）。
2. **Commit 2（AI SDK v7 彻底迁移 + Patch 现代化 + OTel 边界同步）**：
   - 将 `ai` 跨大版本升级至 `7.1.15`，同步 4 个 provider 包（`@ai-sdk/anthropic@4.0.125`、`@ai-sdk/google@4.0.146`、`@ai-sdk/openai@4.0.141`、`@ai-sdk/openai-compatible@3.0.109`）。
   - 彻底迁移至 AI SDK v7 推荐 API（包含软弃用接口：`fullStream` → `stream`、`totalUsage` → `usage`、`createGoogleGenerativeAI` → `createGoogle`、`experimental_include`/`includeRawChunks` → `include`、`experimental_context` → `context`、`finalStep`、规范 `file` part、`MockLanguageModelV4`、`SpeechResult`/`TranscriptionResult`），并补齐 `runner-debug-redaction.ts` 对 v7 嵌套 `data.data` 媒体载荷的脱敏。
   - 删除已由上游原生支持 `video_url` 的 `patches/@ai-sdk__openai-compatible@2.0.96.patch`；重写 ESM-only 单文件 `patches/@ai-sdk__anthropic@4.0.125.patch`。
   - AI SDK v7 已完全移除 `@opentelemetry/api` 依赖；现行生产依赖图中的 `@opentelemetry/api` 传递例外同步更新为 `@modelcontextprotocol/{client,server}@2.6.0`。
3. **Commit 3（`oxlint@^1.98.0` 独立升级与最终门禁收口）**：
   - 将根与 `apps/zcode-cli` 的 `oxlint` 从 `^1.96.0` 升级至 `^1.98.0`，核查双仓 lint 诊断并记录规则处置结果、审计对比与全量静态门禁结果。

## 约束与边界

- **本地三提交，不 push、不打 tag**。
- **不执行真实桌面启动、已退役 App 业务单测、E2E 或制品构建**：仅执行静态检查（format、lint、typecheck、Desktop Main `tsc --noEmit`、architecture、`verify:pre-push`、许可生成与校验）、定点包构建（`@zcode/plugin-api` 与 MCP 插件）及必要工程单测 / CLI adapters & cli 单测；不运行 `bundle:desktop`、`build:sea`、`mise install`。
- **硬禁用与版本保护边界不变**：
  - `packages/shared/src/env.ts` 与既有 ARMS / OTel / Bot / Phone Remote / Remote Workspace / Coding Plan / Data Sync / ZCode Sites 硬禁用边界不变；不新增第一方 `@opentelemetry/*` 声明或运行时导入。
  - 禁止全仓无过滤 `pnpm update -r`：必须保留 CLI `typescript@^5.9.0`、`@zcode/rpc` TypeScript `^5.9.3`、CLI `@types/node@^24.0.0`、`contracts` zod 3、`@zcode/tui` exact pin（`ws: "8.18.0"`, `@types/react: "19.2.0"`）、`apps/zcode-cli/packages/debug` Vite 7 / `@vitejs/plugin-react` 5 / React 19.2.x、`playwright-core` 精确 `1.59.1`、`pnpm@11.27.1`、`electron-builder@^26.18.1`、`electron-updater@^6.8.12`。
  - 禁止修改 `packages/desktop/bundled-agents/**`、历史 spec（`spec/dependency-upgrade-2026-11.md`、`spec/dependency-upgrade-2026-12.md`、`spec/ai-sdk-v6-upgrade-2026-12.md`、`spec/upstream-*.md`、`spec/pre-push-warning-cleanup.md`）以及 Docker E2E 文件。
- **双 lockfile 安装顺序**：先执行仓库根 `pnpm install`，再执行 `pnpm --dir apps/zcode-cli install --ignore-scripts`。

## 不升级项清单

| 依赖 / 项                                                 | 保留原因                                                                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `electron` v45+                                           | 本轮目标上限为 v44 分支最新 `44.13.3`                                                                                                   |
| `typescript` v7                                           | 维持根 `^6.0.3`、CLI `^5.9.0`、`@zcode/rpc` `^5.9.3`                                                                                    |
| `playwright-core` `1.64+`                                 | 已知删除 `lib/generated/injectedScriptSource.js` 与 `incrementalAriaSnapshot()`                                                         |
| `oxfmt` (`0.41.0` → `0.83.0`)                             | 避免大范围无关代码重排                                                                                                                  |
| `vitest` (`4.1.7` patched)                                | 含本地 patch 且跨 15+ 包，本轮不并入                                                                                                    |
| `webdriverio` / `@wdio/*` v10                             | 被 `wdio-electron-service@9.2.1`（含本地 patch）锁定在 v9                                                                               |
| `@babel/runtime` v8                                       | 跨 major，与当前 Babel 7 helpers 不兼容                                                                                                 |
| `hono` v5                                                 | `@hono/node-ws@1.3.2` peerDep 要求 `hono: "^4.6.0"`，留在 `^4.13.27`                                                                    |
| `tsdown`                                                  | 尚处 pre-1.0 且 `tsup` 深嵌入 4 包 35 文件，采用原位升级 `tsup@^9.0.0`                                                                  |
| `node-pty` / `@lydell/node-pty-*`                         | 原生 ABI / staging 契约强绑定                                                                                                           |
| `@arms/rum-electron` / `@larksuiteoapi/node-sdk` / `ssh2` | 硬禁用能力依赖，保持不动                                                                                                                |
| `turbo` (`2.11.17`)                                       | `turbo@2.9.14` 与 `2.11.17` 均拒绝 `apps/zcode-cli/pnpm-workspace.yaml` 的 `../../packages/*` 外部路径，精确锁定原 CLI 兼容版本 `2.9.8` |
| 无关 `packages/ui` 组件库（Radix/Lexical 等）             | 超出本轮桌面与 AI SDK 升级范围                                                                                                          |

## 版本变更矩阵

### Commit 1：Electron 44.13.3、Node 24.24.0、Desktop 及共享依赖

| 包名 / 项                        | 作用域                                                                                                      | 变更前                | 目标                 |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------- | -------------------- |
| Node pin                         | `mise.toml`, `.nvmrc`, CLI `.nvmrc`/`.node-version`, root & CLI `engines.node`, `third-party/runtime`       | `24.23.0`             | `24.24.0`            |
| `electron`                       | `@zcode/desktop`                                                                                            | `44.12.1`             | `44.13.3`            |
| `electron-to-chromium`           | `@zcode/desktop`, root override                                                                             | `1.5.501`             | `1.5.513`            |
| `@electron/rebuild>node-abi`     | root override                                                                                               | `4.40.0`              | `4.45.0`             |
| `undici`                         | `desktop`, `server`, `services`                                                                             | `^6.29.1`             | `^8.14.1`            |
| `@electron/asar`                 | `@zcode/desktop`                                                                                            | `^3.4.1`              | `^4.3.4`             |
| `@puppeteer/browsers`            | `@zcode/desktop`                                                                                            | `2.13.2`              | `3.3.3`              |
| `dotenv`                         | root, `desktop`, CLI root, CLI `cli`                                                                        | `^17.4.2`             | `^18.0.10`           |
| `pkijs`                          | `@zcode/desktop`                                                                                            | `3.4.3`               | `4.0.1`              |
| `asn1js`                         | `@zcode/desktop`（新增直接 `dependencies`）                                                                 | —（传递/peer）        | `^4.1.0`             |
| `tsup`                           | `desktop`, `plugin-api`, `server`, `zcode-server-cli`                                                       | `^8.4.0` / `^8.5.0`   | `^9.0.0`             |
| `esbuild`                        | `desktop`, `server`, `services`, CLI root 及 6 个 CLI 插件/runtime 包                                       | `^0.25.0`             | `^0.28.2`            |
| `@hono/node-server`              | `server`, `zcode-server-cli`, CLI `debug`                                                                   | `^1.19.19`            | `^2.1.13`            |
| `@hono/node-ws`                  | `server`, `zcode-server-cli`                                                                                | `^1.3.0`              | `^1.3.2`             |
| `hono`                           | `server`, `zcode-server-cli`, CLI `debug`                                                                   | `^4.13.23`            | `^4.13.27`           |
| `@modelcontextprotocol/client`   | `desktop`, `ui`, CLI `adapters`/`browser-use-plugin`/`node-repl-host`/`zcode-site-plugin`                   | `2.4.0`               | `2.6.0`              |
| `@modelcontextprotocol/core`     | `desktop`, `ui`, CLI `office-runtime`/`zcode-site-plugin`                                                   | `2.4.0`               | `2.6.0`              |
| `@modelcontextprotocol/server`   | `desktop`, CLI `android-emulator-plugin`/`browser-use-plugin`/`ios-simulator-plugin`/`node-repl-host`       | `2.4.0`               | `2.6.0`              |
| `@modelcontextprotocol/ext-apps` | `desktop`, `ui`, `shared`, CLI `office-runtime`/`zcode-site-plugin`                                         | `2.0.4`               | `2.2.0`              |
| `@modelcontextprotocol/sdk`      | `zcode-cua` (`^`), CLI `office-runtime`/`zcode-site-plugin`                                                 | `1.32.2`              | `1.32.3`             |
| `@babel/runtime`                 | `@zcode/desktop`                                                                                            | `^7.29.13`            | `^7.29.20`           |
| `@napi-rs/keyring`               | `desktop`, `server`, `shared`, `zcode-server-cli`, CLI `cli`                                                | `2.1.2`               | `2.1.3`              |
| `node-forge`                     | `desktop`, `server`, `services`, CLI `adapters`                                                             | `^1.4.4`              | `^1.4.5`             |
| `tar`                            | `desktop`, `zcode-server-cli`                                                                               | `8.1.3`               | `8.1.10`             |
| `ws`                             | `desktop`, `server`, `zcode-server-cli`, `web`, `shared`（不含 `tui`）                                      | `8.23.1` / `^8.23.1`  | `8.23.4` / `^8.23.4` |
| `vite`                           | `dev-docs`, `desktop`, `e2e-report`, `formal-proof`, `stream-animate`, `web`, `web-share`（不含 `debug`）   | `^8.4.1`              | `^8.4.4`             |
| `@types/react`                   | `dev-docs`, `desktop`, `e2e-report`, `share-ui`, `stream-animate`, `ui`, `web`, `web-share`（不含 CLI）     | `^19.3.3`             | `^19.3.4`            |
| `@types/node`                    | root, `e2e-report`, `provider-node`, `server`, `services`, `stream-animate`, `zcode-server-cli`（不含 CLI） | `^25.9.9`             | `^25.9.13`           |
| `form-data`                      | `server`                                                                                                    | `^4.0.6`              | `^4.0.7`             |
| `@streamdown/mermaid`            | `ui`, `share-ui`                                                                                            | `^1.0.4`              | `^1.0.6`             |
| `proxy-agent`                    | CLI root, CLI `adapters`                                                                                    | `^8.0.1`              | `^8.0.3`             |
| `border-beam`                    | root                                                                                                        | `^1.0.1`              | `^1.4.1`             |
| `d3-path`                        | root                                                                                                        | `^3.1.0`              | `^3.1.1`             |
| `@tanstack/react-virtual`        | root, `ui`（`devDependencies` + `peerDependencies`）                                                        | `^3.13.23`            | `^3.15.4`            |
| `concurrently`                   | root                                                                                                        | `^9.1.2`              | `^9.2.5`             |
| `knip`                           | root                                                                                                        | `^6.0.6`              | `^6.56.2`            |
| `tar-stream`                     | root                                                                                                        | `3.1.8`               | `3.3.0`              |
| `tsx`                            | root, `server`, `stream-animate`, `zcode-server-cli`, CLI root/`debug`/`tui`/2 tools                        | `^4.19.4` / `^4.20.0` | `^4.23.16`           |

### Commit 2：AI SDK v7 迁移

| 包名 / Patch                      | 作用域                           | 变更前          | 目标                                      |
| --------------------------------- | -------------------------------- | --------------- | ----------------------------------------- |
| `ai`                              | `packages/ui`, CLI `adapters`    | `6.0.343`       | `7.1.15`                                  |
| `@ai-sdk/anthropic`               | CLI `adapters`                   | `3.0.146`       | `4.0.125`                                 |
| `@ai-sdk/google`                  | CLI `adapters`                   | `3.0.152`       | `4.0.146`                                 |
| `@ai-sdk/openai`                  | CLI `adapters`                   | `3.0.147`       | `4.0.141`                                 |
| `@ai-sdk/openai-compatible`       | CLI `adapters`                   | `2.0.96`        | `3.0.109`                                 |
| `@ai-sdk/openai-compatible` patch | root & CLI `pnpm-workspace.yaml` | `2.0.96` patch  | **删除**（上游原生支持 `video_url`）      |
| `@ai-sdk/anthropic` patch         | root & CLI `pnpm-workspace.yaml` | `3.0.146` patch | 重写为 `4.0.125` ESM-only `dist/index.js` |

### Commit 3：Linter 工具链

| 包名     | 作用域                                             | 变更前    | 目标      |
| -------- | -------------------------------------------------- | --------- | --------- |
| `oxlint` | root `package.json`, `apps/zcode-cli/package.json` | `^1.96.0` | `^1.98.0` |

## 关键适配设计与唯一所有者

### Commit 1 适配

1. **`undici@8.14.1` ProxyAgent 隧道契约**（唯一所有者：`packages/services/src/providers/api/nodeApiNetwork.ts`）：
   - `undici@8` 对明文 `http://` 目标默认由 CONNECT 隧道改为 RFC 9112 绝对 URI 转发。
   - 在 `createDispatcher` 与 `packages/desktop/test/remoteAssetHttpProxy.test.ts` 的 `ProxyAgent` 构造处显式传递 `proxyTunnel: true`，维持既有 CONNECT 代理语义。
2. **`@electron/asar@4.3.4` ESM-only 与 CLI 路径**（调用点：`electron-builder.config.js`、`bundle.mjs`、`packaged-runtime-imports.mjs` 及 2 个测试）：
   - CLI 路径从 `bin/asar.js` 迁移至 `bin/asar.mjs`，且因 `exports` 不再暴露 `./package.json`，4 处解析改为 `resolve(dirname(require.resolve("@electron/asar")), "..", "bin", "asar.mjs")`。
   - `packaged-runtime-imports.mjs` 由 `require("@electron/asar")` 改为顶层 ESM `import { extractFile, listPackage } from "@electron/asar"`。
   - 新增传递依赖 `proxy-agent-negotiate@1.1.0`（来自 `proxy-agent@8.0.3`）缺失独立 `LICENSE`，已在 `third-party/npm-overrides.json` 按仓库既有 `publisher-license-identifier-and-standard-terms` 规则补录。
3. **`pkijs@4.0.1` + `asn1js@^4.1.0` 打包闭环**（唯一所有者：`packages/desktop/package.json`、`electron-builder.config.js`、`scripts/bundle.mjs`）：
   - `pkijs@4` 将 `asn1js` 迁入 `peerDependencies`，而 `runtime-dependency-closure.mjs` 仅遍历 `dependencies` / `optionalDependencies`。
   - 显式声明 `asn1js@^4.1.0` 为 `packages/desktop` 生产依赖，并同步加入 `REQUIRED_ASAR_RUNTIME_MODULES` 与 `requiredRuntimeModules`。
4. **MCP `2.6.0` OTel 传递例外**：
   - `@modelcontextprotocol/{client,server}@2.6.0` 静态引入 `@opentelemetry/api@~1.9.0`；维持 3 条 `zod: 4.6.7` scoped overrides 防止与工作区 zod 产生双重类型。
5. **`d3-path@3.1.1` Vite alias 修复（Warm Windows build caches 失败补丁）**：
   - `d3-path@3.1.1` 停止发布 `src/index.js`（仅发布 `dist/**/*.js` 与 `dist/**/*.mjs`，`main`/`exports.default` 指向 `./dist/d3-path.mjs`），导致 `packages/desktop/vite.config.ts` 与 `packages/web/vite.config.ts` 中硬编码的 `../../node_modules/d3-path/src/index.js` 在 `vite build` 阶段报 `[UNLOADABLE_DEPENDENCY]`。
   - 两份 Vite 配置改为从仓库根 `package.json` 创建 `createRequire` 动态调用 `rootRequire.resolve("d3-path")`，既保持锁定根部 3.x（暴露 `Path` / `path`），又不再依赖包内部源码目录结构。
   - 将 `packages/desktop/vite.config.ts` 纳入 `.github/workflows/warm-windows-caches.yml` 的 `on.push.paths`，确保桌面渲染层 Vite 配置变更自动触发 Windows 构建 canary。
   - 在 `packages/desktop/test/viteRendererConfig.test.ts` 与 `packages/web/test/viteConfigLoad.test.ts` 补齐 `d3-path` alias 目标存在性与 `Path` / `path` 导出回归测试。

### Commit 2 适配

1. **AI SDK v7 ESM-only 与 patch 现代化**：
   - `@ai-sdk/openai-compatible@3.0.109` 原生支持 `video` → `video_url`，删除旧 patch。
   - `@ai-sdk/anthropic@4.0.125` 仅包含 `dist/index.js`，补齐 `else if (topLevel === "video")` 分支并复用 `resolveFullMediaType({ part })` 与 `convertToBase64(part.data.data)`。
2. **`packages/ui/src/components/ai-elements/*`**：
   - `context.tsx` 改用 `usage?.outputTokenDetails?.reasoningTokens` 与 `usage?.inputTokenDetails?.cacheReadTokens`。
   - `audio-player.tsx` / `transcription.tsx` 改用稳定类型 `SpeechResult` / `TranscriptionResult`。
   - `image.tsx` 保留 `Experimental_GeneratedImage`（`ai@7.1.15` 未导出 `GeneratedImage`）。
3. **`apps/zcode-cli/packages/adapters/src/model/*`**：
   - `model-execution.ts`：`createGoogleGenerativeAI` → `createGoogle`。
   - `tool-transform.ts`：`options.experimental_context` → `options.context`。
   - `runner-options.ts`：`experimental_include` 与 `includeRawChunks` 收敛至 `include`；保留 `allowSystemInMessages: true`（v7 默认拒绝 messages 内 system 消息）。
   - `runner-stream.ts`：`fullStream` → `stream`；`resolveStreamResponseHeaders` 优先读 `finalStep.response.headers`，缺失时回退顶层 `response`。
   - `runner-diagnostics.ts` / `runner-generate.ts` / `runner-debug.ts`：结果侧优先使用 `usage` 与 `finalStep.{request,response,providerMetadata,reasoning}`（兼容精简 mock 对象）；流式 `finish` chunk 保持 `totalUsage`（`ai@7.1.15` 的 `TextStreamFinishPart` 仍为 `totalUsage`）。
   - `transform.ts` / `tool-result-media-projection.ts`：user 图片与 tool-result 图片/文件统一迁移为 v7 规范 `file` part（tool-result 使用 `{ type: "file", mediaType, data: { type: "data", data }, filename? }`）。
   - `runner-debug-redaction.ts`（安全修复）：补充对 v7 tool-result `file` part 嵌套对象 `{ type: "data", data: "<string>" }` 内层 base64 载荷的脱敏，防止媒体载荷泄漏进 model-io 日志。
4. **`apps/zcode-cli/packages/cli/src/runtime-warnings.ts` 与 `tests/tui-console.test.ts`**：
   - `ai@7` 将警告输出从 `console.warn` 改为 `process.emitWarning`，Node 会在下一 tick 写入带 `(node:<pid>) Warning: ` 前缀及 `--trace-warnings` 提示行的 stderr。
   - `runtime-warnings.ts` 兼容可选 `(node:<pid>) Warning: ` 前缀并在匹配时置位 `dropNextTraceHint = true`；`tui-console.test.ts` 升级为 `MockLanguageModelV4`，在断言 `tui.bufferedOutput` 前 `await new Promise((r) => setImmediate(r))`，并将测试内的 `process.stderr.write` 定向到测试 `stderr.stream` 以验证真实拦截链路。
5. **`packages/ui/src/components/ai-elements/agent.tsx` 与 `tool-transform.ts` 类型适配**：
   - `agent.tsx`：`ai@7` 允许 `tool.description` 为动态函数，静态预览处加 `typeof tool.description === "string"` 守卫。
   - `tool-transform.ts`：`ai@7` 的 `tool()` 重载改为三泛型 `<INPUT, OUTPUT, CONTEXT>`，移除旧二泛型标注交由 `inputSchema` 推断。
6. **AI SDK v7 额外运行时变更发现（超出官方迁移指南）**：
   - `finalStep.reasoning` 携带的是 `providerOptions` 而非 `providerMetadata`（顶层 `result.reasoning` 由 `convertToReasoningOutputs` 映射而来）；`runner-normalization.ts` 已兼容 `part.providerMetadata ?? part.providerOptions`，修复 Anthropic thinking 签名与 Google `thoughtSignature` 丢失。
   - `@ai-sdk/openai@4.0.141` Responses API 将 `error-text` tool output 包装为 `JSON.stringify({ error: output.value })`。
   - `ai@7` `generateText` 默认 `include.requestBody` 与 `include.responseBody` 为 `false`，且默认拒绝 `messages` 中包含 `{ role: "system" }`（须显式传 `allowSystemInMessages: true`）。

## 正反路径与验收场景

1. **正路径（Toolchain & Electron）**：Node 全仓 pin 为 `24.24.0`，`third-party/runtime/sources.json` 记录 `node-24.24.0-LICENSE.txt` 及其真实 SHA-256；`electronToChromium("44.13.3")` 返回 `"152.0.7977.169"`。
2. **正路径（`undici@8` / `@electron/asar@4` / `pkijs@4`）**：`remoteAssetHttpProxy.test.ts` 通过 `ProxyAgent({ proxyTunnel: true })` 完成 CONNECT 隧道；`app-asar-repack.test.ts` 与 `packagedPlatformDependencyPrune.test.ts` 通过 `bin/asar.mjs`；纯 Node 验证 `desktopNetworkPolicy.ts` 基于 `pkijs@4` + `asn1js@4` 的自签 CA 链验证。
3. **正路径（`tsup@9` / `esbuild@0.28.2` / MCP `2.6.0`）**：`@zcode/plugin-api`、`@zcode/android-emulator-plugin`、`@zcode/ios-simulator-plugin` 构建通过，`tsupChunkIsolation.test.ts` 与 `packaging.test.ts` 通过。
4. **正路径（AI SDK v7 与 OTel 清理）**：`@zcode/adapters` 与 `tui-console.test.ts` 测试通过；`pnpm why --prod -r @opentelemetry/api` 不再包含 `ai` 或任何 `@ai-sdk/*`（仅剩余 `@modelcontextprotocol/{client,server}@2.6.0`）。
5. **反路径（脱敏与受保护边界）**：`runner-debug-media-redaction.test.ts` 确认 v7 嵌套 `data.data` 媒体载荷不泄漏；`playwright-core` 双锁文件保持 `1.59.1`；CLI `typescript`、`tui`、`debug`、`contracts` zod 3 及硬禁用常量未被改动。
6. **正路径（`d3-path@3.1.1` alias）**：`desktop` 与 `web` Vite 配置的 `d3-path` alias 均解析到真实存在的 `node_modules/d3-path/dist/d3-path.mjs`，动态导入包含 `Path` 与 `path` 函数导出（不命中 1.x 或已移除的 `src/index.js`）。

## 需要人工验收的运行时项（本次静态阶段未执行）

1. Electron `44.13.3` 真实桌面启动与 IAB 页面 `domSnapshot()`（含 `playwright-core@1.59.1` 注入）。
2. 真实打包产物（`app.asar`）检查：`asn1js`、`pkijs`、`undici`、`@electron/asar` 均正确打入且无 `MODULE_NOT_FOUND`。
3. 桌面端使用自定义代理/CA 与流式模型请求（OpenAI Responses、Anthropic、OpenAI Compatible 视频输入及 `zcode-plan` 流式响应）。

## 验证记录

### 1. 三个本地提交

- **Commit 1（`a20db812`）**：`chore(deps): upgrade Electron to 44.13.3, Node to 24.24.0, and desktop/shared dependencies`（65 个文件，Electron `44.13.3`、Node `24.24.0`、`undici@8.14.1`、`@electron/asar@4.3.4`、`pkijs@4.0.1` + `asn1js@^4.1.0`、`tsup@9.0.0`、`esbuild@0.28.2`、MCP `2.6.0`、`turbo` 精确锁定 `2.9.8`、`playwright-core` 5 处 manifest 保持 `1.59.1`）。
- **Commit 2（`fa9d27e0`）**：`feat(deps): migrate Vercel AI SDK to v7 (7.1.15) and drop AI SDK OTel dependency`（59 个文件，`ai@7.1.15` + 4 个 `@ai-sdk/*`，删除 `openai-compatible` 旧 patch，重写 ESM-only `@ai-sdk/anthropic@4.0.125` patch，同步更新 OTel 例外说明与 `third-party/npm-overrides.json` 中 `@ai-sdk/provider-utils@5.0.96`）。
- **Commit 3（当前提交）**：`chore(lint): upgrade oxlint to ^1.98.0 and record verification results`（根与 `apps/zcode-cli` 的 `oxlint` `^1.96.0` → `^1.98.0`）。

### 2. OTel 生产依赖树（`pnpm why --prod -r @opentelemetry/api`）

AI SDK v7 已完全从生产依赖图中移除 `@opentelemetry/api`（零 `ai` / `@ai-sdk/*` 节点）；根目录与 `apps/zcode-cli` 仅保留 `@modelcontextprotocol/{client,server}@2.6.0` 引入的单一版本 `@opentelemetry/api@1.9.1`：

- 根目录：`@opentelemetry/api@1.9.1` ← `@modelcontextprotocol/client@2.6.0`（`@modelcontextprotocol/ext-apps@2.2.0`、`@zcode/adapters`、`@zcode/desktop`、`@zcode/ui`）& `@modelcontextprotocol/server@2.6.0`（`@modelcontextprotocol/ext-apps@2.2.0`、`@zcode/android-emulator-plugin`、`@zcode/browser-use-plugin`、`@zcode/desktop`、`@zcode/ios-simulator-plugin`、`@zcode/node-repl-host`）。
- `apps/zcode-cli`：`@opentelemetry/api@1.9.1` ← `@modelcontextprotocol/client@2.6.0`（`@zcode/adapters`）& `@modelcontextprotocol/server@2.6.0`（`@zcode/android-emulator-plugin`、`@zcode/browser-use-plugin`、`@zcode/ios-simulator-plugin`、`@zcode/node-repl-host`）。

### 3. `pnpm audit --prod --json` 对比

| 作用域             | 生产依赖总数 | critical | high          | moderate      | low          | 合计           |
| ------------------ | ------------ | -------- | ------------- | ------------- | ------------ | -------------- |
| 根目录（升级前）   | 1200         | 2        | 70            | 112           | 18           | 202            |
| 根目录（升级后）   | 1208         | 2        | **60（-10）** | **78（-34）** | **14（-4）** | **154（-48）** |
| CLI 独立锁（当前） | 410          | 1        | 18            | 30            | 7            | 56             |

### 4. `oxlint@^1.98.0` 升级与静态门禁结果

- 根目录 `pnpm lint`：**0 errors**，32 warnings（较 `1.96.0` 新增 2 项无关既有代码的 `eslint(no-unused-private-class-members)`：`packages/web/src/web-remote-control/adapters/webRemoteControlTransport.ts:56` 与 `packages/desktop/src/main/browserView/browserGuestManager.ts:4120`；未修改 `.oxlintrc.json`）。`packages/ui/src/components/ai-elements/*` 无新增 `react-hooks/*` 告警。
- CLI `pnpm --dir apps/zcode-cli lint`：**0 errors**，173 warnings，2 项原样上游 `max-lines` 存量。
- 类型检查：`pnpm typecheck` 退出码 0；`pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit --pretty false` 退出码 0；`pnpm --dir apps/zcode-cli typecheck` 45/45 tasks 通过（`turbo 2.9.8`）。
- 架构 / 格式 / 许可：`pnpm architecture:check --changed`（0 violations）、`pnpm fmt:check`（10275 files）、`git diff --check` 均通过；`node scripts/licenses.mjs notices && node scripts/licenses.mjs check` 通过（`1200 package versions`、`20 copied components`、`18 native archives`、`2408` 个实装包、`10` 项构建依赖复核；Commit 3 后 `THIRD-PARTY-NOTICES.md` 与 `third-party/inventory.json` 同步验证通过）。
- Pre-push 子检查：`docs:stale-phrases:check`（2376 files 无陈旧词）、`db:schema:check`（8/8 契约测试 + 双 SQLite schema 兼容）、`test:architecture`（61 passed / 1 skipped / 0 failed）全部通过；提交 Commit 3 后执行完整 `pnpm verify:pre-push`。

### 5. 定点测试与构建验证

- **Commit 1 工程测试与构建（全部通过）**：`packaging.test.ts`（35 通过 / 1 skip）、`electronBuilderSecurity.test.ts`（15/15）、`app-asar-repack.test.ts`（1/1）、`packagedPlatformDependencyPrune.test.ts`（1/1）、`desktop-native-package-policy.test.ts`（11/11）、`tsupChunkIsolation.test.ts`（15/15）、`e2eElectronBinary.test.ts`（6/6）、`chromedriverPreflight.test.ts`（9/9）、`remoteAssetHttpProxy.test.ts`（1/1）；`@zcode-dev/plugin-api`（`tsup v9.0.0`）与 `@zcode/{android-emulator-plugin,ios-simulator-plugin}`（`esbuild@0.28.2` + MCP `2.6.0`）构建通过；纯 Node 验证 `pkijs@4.0.1` + `asn1js@4.1.0` 自签 CA 链（有效证书返回 `0`，错误主机返回 `-3`）。
- **Commit 2 AI SDK v7 测试**：
  - `apps/zcode-cli/packages/cli/tests/tui-console.test.ts`：**6/6 通过**。
  - `apps/zcode-cli/packages/adapters` AI SDK v7 目标测试（14 个文件全部通过，并在修复 `runner-diagnostics.ts` / `tool-transform.ts` 类型后重跑 6 个核心文件 199/199 通过）：`runner-options`（41/41）、`video-wire`（5/5）、`runner-debug-media-redaction`（7/7）、`model-transform-tool-media`（17/17）、`model-transform`（32/32）、`empty-tool-name-projection`（11/11）、`openai-responses-json-compat`（6/6）、`runner-provider-business-network`（11/11）、`runner`（131/131）、`runtime-reasoning-provider-replay`（25/25）、`google-signature-replay`（3/3）、`mcp-provider-trajectory`（1/1）、`mcp-server-wait-wire`、`tool-search-wire`（7/7）。
  - **既有/无关失败（如实记录，未修改）**：
    - `anthropic-request-metadata.test.ts`（3/9 失败）：fork 已在 `anthropic-request-metadata.ts:10` 刻意移除请求中的 `device_id`。
    - `attachment-resume-wire.test.ts`（5 项失败）：仅 cold resume 历史多出时间戳字段 `time`，与 AI SDK v7 无关。
    - `goal-verifier-model-options.test.ts`（1 项失败）：使用 mock `executor`（未引入 `ai`），仅 `retry=true` + `account:bigmodel-start-plan` 返回 4 次而非 3 次。
    - 早期 `@zcode/adapters` 全量基线在 Windows 下另有多项 POSIX `chmod`/路径断言失败，属于环境基线差异。

### 6. 静态消融实验记录

审视 `a20db812~1..HEAD` 非锁文件变更（含 `node-24.24.0-LICENSE.txt` 2946 行，其余 110 个文件净 `+819/-537`）：

- **已移除的冗余**：删除 2 份旧 AI SDK patch（`openai-compatible@2.0.96`、`anthropic@3.0.146`）；移除 2 条已过时的 `third-party/npm-overrides.json` 覆盖（`quickjs-wasi@2.2.0`、`@hono/node-ws@1.3.0`）；移除 `tool-transform.ts` 中 `ai@7` 不再兼容且可由 `inputSchema` 自动推断的二泛型参数 `<unknown, never>` / `<unknown, unknown>`。
- **保留项及理由**：
  - `nodeApiNetwork.ts` `proxyTunnel: true`：`undici@8` 明文 `http://` 默认改为 RFC 9112 绝对 URI，保留以维持 CONNECT 隧道契约。
  - `resolve(dirname(require.resolve("@electron/asar")), "..", "bin", "asar.mjs")`：根仍解析到 `electron-builder` 传递的 `3.4.1`，desktop 解析到 `4.3.4` 且其 `exports` 不暴露 `./package.json`。
  - `runner-diagnostics.ts` / `runner-stream.ts` / `runner-debug.ts` 的 `finalStep` → 顶层回退，以及 `runner-normalization.ts` 的 `providerMetadata ?? providerOptions`：分别用于兼容精简 mock 与修复 `ai@7` `finalStep.reasoning` 签名字段名差异。
  - `runner-options.ts` 的 `allowSystemInMessages: true` 与 `shouldIncludeStreamResponseBody`：`ai@7` 默认拒绝 `messages` 内 system 消息并默认关闭 `responseBody`。
  - `agent.tsx` 的 `typeof tool.description === "string"`：`ai@7` 将 `tool.description` 放宽为 `string | ((options) => string)`。
  - `runtime-warnings.ts` 的可选 `(node:<pid>) Warning: ` 前缀与 `dropNextTraceHint`：`ai@7` 改用 `process.emitWarning`。
  - **补丁回归（`d3-path@3.1.1` Vite alias）**：
    - 净变更（不含本 spec）：5 个文件（`packages/desktop/vite.config.ts`、`packages/web/vite.config.ts`、`.github/workflows/warm-windows-caches.yml`、`packages/desktop/test/viteRendererConfig.test.ts`、`packages/web/test/viteConfigLoad.test.ts`），`+54 / -10`；消融确认桌面端直接将 `d3-path` 收敛进既有 `desktopRendererDependencyAliases`（删除 `resolve.alias` 中重复的硬编码项），Web 端复用既有 `REPO_ROOT`，未新增依赖或辅助模块。
    - 实测验证：`pnpm test:engineering packages/desktop/test/viteRendererConfig.test.ts packages/web/test/viteConfigLoad.test.ts`（`24 passed | 2 skipped (26)`，2 个 skipped 为既有 Windows 跳过项）、`pnpm typecheck`、`pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit`、`pnpm lint`（0 errors、4 条未改动上游存量 warning）、`pnpm fmt:check`（10276 files）、`pnpm architecture:check --changed`（0 violations）、`pnpm run docs:stale-phrases:check`（2376 files）与 `git diff --check` 均通过。按 `AGENTS.md` 未执行本地完整 `bundle:desktop`、E2E 或应用启动；推送至 `dev` 后由 `warm-windows-caches.yml` 完成 Windows 打包验证。
