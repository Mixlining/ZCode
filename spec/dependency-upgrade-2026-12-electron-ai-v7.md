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
4. **`apps/zcode-cli/packages/cli/tests/tui-console.test.ts`**：
   - `MockLanguageModelV3` → `MockLanguageModelV4`。

## 正反路径与验收场景

1. **正路径（Toolchain & Electron）**：Node 全仓 pin 为 `24.24.0`，`third-party/runtime/sources.json` 记录 `node-24.24.0-LICENSE.txt` 及其真实 SHA-256；`electronToChromium("44.13.3")` 返回 `"152.0.7977.169"`。
2. **正路径（`undici@8` / `@electron/asar@4` / `pkijs@4`）**：`remoteAssetHttpProxy.test.ts` 通过 `ProxyAgent({ proxyTunnel: true })` 完成 CONNECT 隧道；`app-asar-repack.test.ts` 与 `packagedPlatformDependencyPrune.test.ts` 通过 `bin/asar.mjs`；纯 Node 验证 `desktopNetworkPolicy.ts` 基于 `pkijs@4` + `asn1js@4` 的自签 CA 链验证。
3. **正路径（`tsup@9` / `esbuild@0.28.2` / MCP `2.6.0`）**：`@zcode/plugin-api`、`@zcode/android-emulator-plugin`、`@zcode/ios-simulator-plugin` 构建通过，`tsupChunkIsolation.test.ts` 与 `packaging.test.ts` 通过。
4. **正路径（AI SDK v7 与 OTel 清理）**：`@zcode/adapters` 与 `tui-console.test.ts` 测试通过；`pnpm why --prod -r @opentelemetry/api` 不再包含 `ai` 或任何 `@ai-sdk/*`（仅剩余 `@modelcontextprotocol/{client,server}@2.6.0`）。
5. **反路径（脱敏与受保护边界）**：`runner-debug-media-redaction.test.ts` 确认 v7 嵌套 `data.data` 媒体载荷不泄漏；`playwright-core` 双锁文件保持 `1.59.1`；CLI `typescript`、`tui`、`debug`、`contracts` zod 3 及硬禁用常量未被改动。

## 需要人工验收的运行时项（本次静态阶段未执行）

1. Electron `44.13.3` 真实桌面启动与 IAB 页面 `domSnapshot()`（含 `playwright-core@1.59.1` 注入）。
2. 真实打包产物（`app.asar`）检查：`asn1js`、`pkijs`、`undici`、`@electron/asar` 均正确打入且无 `MODULE_NOT_FOUND`。
3. 桌面端使用自定义代理/CA 与流式模型请求（OpenAI Responses、Anthropic、OpenAI Compatible 视频输入及 `zcode-plan` 流式响应）。

## 验证记录（执行阶段补充）

_待 Commit 1 / Commit 2 / Commit 3 完成后填入真实数据（含 `pnpm audit --prod --json` 对比、OTel 依赖树、`oxlint@1.98.0` 规则处置与各门禁真实退出码）。_
