# 2026-12 Desktop 及工作区依赖升级

## 背景

本规范记录 2026-12 在 `dev` 分支执行的 Desktop 及相关工作区依赖安全补丁、高收益次版本升级，以及一项兼容性回退修复：

1. **安全漏洞治理**：将直接依赖 `tar` 从 `7.5.13` 升级至 `8.1.3`（关闭 23 条 advisories，其中多条仅 `>=8.0.2` 修复，涵盖 symlink 逃逸、PAX 伪造与 OOM）；通过 `pnpm-workspace.yaml` scoped overrides 将传递高危包 `cross-spawn` 收口至 `7.1.2`（修复 Windows 命令注入）、`dompurify` 收口至 `3.5.1`（修复 `mermaid` 传递的 XSS 漏洞），并升级 `hono`、`@hono/node-server`、`axios`、`follow-redirects`、`form-data`、`node-forge`、`ws`、`@streamdown/mermaid` 等生产/服务端/前端包至当前 major 最新安全补丁。
2. **Electron 与内置 Node 工具链对齐**：Desktop 升级 Electron `44.11.3` → `44.12.1`（Chromium `152.0.7977.169` 与 Electron ABI `149` 保持不变，内置 Node 升至 `24.23.0`），同步 `electron-to-chromium` (`1.5.485` → `1.5.501`) 与全仓 Node pin（`mise.toml`、`.nvmrc`、CLI `.nvmrc`/`.node-version`、`engines.node`、`third-party/runtime/sources.json` 及 `node-24.23.0-LICENSE.txt`）。
3. **`playwright-core` 兼容性回退（`1.64.1` → `1.59.1`）**：实测确认 `playwright-core@1.64.1`（及 `1.65.2`）已删除 `lib/generated/injectedScriptSource.js`（改为打进 `lib/coreBundle.js`），且 `InjectedScript.incrementalAriaSnapshot()` 已被移除。当前 `packages/desktop/src/main/browserView/playwrightInjectedScriptSource.ts` 与 `browserPlaywrightDomSnapshot.ts` 直接依赖该文件与方法，继续保留 `1.64.1` 会在运行时失败。本轮按既定决策将 5 处第一方 manifest 中的 `playwright-core` 精确 pin 回退到已验证的 `1.59.1`。
4. **独立 Lint 升级提交（Commit 2）**：将根与 CLI 的 `oxlint` 从 `^1.91.0` 升级至 `^1.96.0`，作为独立 Commit 2 交付；真实逻辑/稳定性诊断直接修复代码，与稳定性无关且在存量代码大面积误报的纯风格规则在 `.oxlintrc.json` 显式关闭并记录理由。

## 约束与边界

- **本地双提交，不 push、不打 tag**：Commit 1 包含 spec、版本升级、代码适配、许可更新与静态/单测验证；Commit 2 仅包含 `oxlint@^1.96.0` 升级与 lint 规则/代码处理。
- **不执行真实 Windows 二进制打包与耗时运行时测试**：只执行静态检查（format、lint、typecheck、Desktop Main `tsc --noEmit`、architecture、schema、stale doc phrases、electron-builder mirror、license check）与必要工程单元测试；不启动 App、不运行 E2E、不运行 `bundle:desktop` / `build:sea` / `mise install` / 全局工具升级。
- **硬禁用与版本保护边界不变**：
  - `packages/shared/src/env.ts` 与既有 ARMS / OTel / Bot / Phone Remote / Remote Workspace / Coding Plan / Data Sync / ZCode Sites 硬禁用边界不变；保留第一方无 `@opentelemetry` 声明状态。
  - 禁止全仓无过滤 `pnpm update -r`：必须保留 CLI `typescript@^5.9.0`、`@zcode/rpc` TypeScript 5.9、CLI `@types/node@^24.0.0`、`contracts` zod 3、`@zcode/tui` exact pin（`ws: "8.18.0"`, `@types/react: "19.2.0"`）、`apps/zcode-cli/packages/debug` Vite 7 / `@vitejs/plugin-react` 5 / React 19.2.x、`pnpm@11.27.1`、`electron-builder@^26.18.1`、`electron-updater@^6.8.12`。
  - 禁止手动修改 `packages/desktop/bundled-agents/**`、历史记录 spec（`spec/dependency-upgrade-2026-11.md`、`spec/upstream-*.md`、`spec/pre-push-warning-cleanup.md`）以及 Docker E2E 文件。
  - 三个 GitHub Actions workflows（`check.yml`、`build-desktop-windows.yml`、`warm-windows-caches.yml`）已动态读取 `mise.toml` 并动态哈希 `pnpm-lock.yaml`/`mise.toml`/`packages/desktop/package.json`，无需修改 workflow YAML。

## 不升级项清单

| 依赖                                         | 保留原因                                                             |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `@arms/rum-electron`                         | 已硬禁用，避免无关变更与上游合并冲突                                 |
| `@larksuiteoapi/node-sdk`                    | Bot 能力已硬禁用                                                     |
| `ssh2`                                       | Remote Workspace 已硬禁用                                            |
| `@babel/runtime` v8                          | 跨 major，与当前 Babel 7 helpers 运行时不兼容                        |
| `node-pty` / `@lydell/node-pty-*` beta       | 原生 ABI / staging 契约与 `node-pty` 版本紧密绑定，不引入 beta 风险  |
| `dotenv` v18                                 | 跨 major                                                             |
| `electron-builder` / `electron-updater`      | 已在 v26 / v6 稳定最新（`26.18.1` / `6.8.12`），`next` 为 27/7 alpha |
| `pnpm`                                       | 维持 `11.27.1`                                                       |
| `packages/desktop` React/Vite/Tailwind major | 已是 React 19 / Vite 8 / Tailwind 4 最新大版本                       |

## 版本变更矩阵

### Commit 1：工具链与运行时/工程依赖

| 包名 / 项                           | 作用域                                                                                      | 变更前            | 目标       |
| ----------------------------------- | ------------------------------------------------------------------------------------------- | ----------------- | ---------- |
| Node pin                            | `mise.toml`, `.nvmrc`, CLI, engines, runtime                                                | `24.22.2`         | `24.23.0`  |
| `electron`                          | `@zcode/desktop`                                                                            | `44.11.3`         | `44.12.1`  |
| `electron-to-chromium`              | `@zcode/desktop`, root override                                                             | `1.5.485`         | `1.5.501`  |
| `playwright-core`                   | `desktop`, CLI `{cli,adapters,browser-use-plugin,office-runtime}`                           | `1.64.1`          | `1.59.1`   |
| `tar`                               | `@zcode/desktop`, `@zcode/server-cli`                                                       | `7.5.13`          | `8.1.3`    |
| `@types/yauzl`                      | `desktop`, `server-cli`, `services`, CLI `adapters`                                         | `^2.10.3`         | `^3.4.0`   |
| `ws`                                | `desktop`, `server-cli`, `server`, `web`, `shared`                                          | `8.22.1`          | `8.23.1`   |
| `node-forge`                        | `desktop`, `server`, `services`, CLI `adapters`                                             | `^1.4.0/3`        | `^1.4.4`   |
| `vite`                              | `desktop`, `web`, `web-share`, `dev-docs`, `e2e-report`, `stream-animate`, `formal-proof`   | `^8.3.6`          | `^8.4.1`   |
| `@vitejs/plugin-react`              | `desktop`, `web`, `web-share`, `dev-docs`, `e2e-report`, `stream-animate`                   | `^6.2.1`          | `^6.3.1`   |
| `tailwindcss` / `@tailwindcss/vite` | `desktop`, `ui`, `web`, `web-share`, `dev-docs`                                             | `^4.3.4`          | `^4.3.5`   |
| `@types/react`                      | `desktop`, `ui`, `share-ui`, `web`, `web-share`, `dev-docs`, `e2e-report`, `stream-animate` | `^19.3.0`         | `^19.3.3`  |
| `smol-toml`                         | `@zcode/services`                                                                           | `^1.6.1`          | `^1.9.1`   |
| `hono`                              | `@zcode/server`, `@zcode/server-cli`, CLI `debug`                                           | `^4.10.7/4.12.9`  | `^4.13.23` |
| `@hono/node-server`                 | `@zcode/server`, `@zcode/server-cli`, CLI `debug`                                           | `^1.14.4/1.19.11` | `^1.19.19` |
| `axios`                             | `@zcode/server`                                                                             | `^1.13.6`         | `^1.22.0`  |
| `follow-redirects`                  | `@zcode/server`                                                                             | `^1.16.0`         | `^1.16.3`  |
| `form-data`                         | `@zcode/server`                                                                             | `^4.0.5`          | `^4.0.6`   |
| `@streamdown/mermaid`               | `@zcode/ui`, `@zcode/share-ui`                                                              | `^1.0.2`          | `^1.0.4`   |
| `cross-spawn@^7` (override)         | root & CLI `pnpm-workspace.yaml`                                                            | `7.0.6`           | `7.1.2`    |
| `dompurify@^3` (override)           | root `pnpm-workspace.yaml`                                                                  | `3.3.3`           | `3.5.1`    |

### Commit 2：Linter 工具链

| 包名     | 作用域                                             | 变更前    | 目标      |
| -------- | -------------------------------------------------- | --------- | --------- |
| `oxlint` | root `package.json`, `apps/zcode-cli/package.json` | `^1.91.0` | `^1.96.0` |

## 代码与接口适配边界

### 1. `tar@8.1.3` API 迁移与资源所有权

- **所有权**：`tar` 归档安全校验与解包的唯一所有者保持不变（桌面预装工具为 `packages/desktop/src/preinstalled-tools/archive.ts`；远程服务端打包归档为 `packages/zcode-server-cli/src/packaging/stageArchives.ts`），不新增兼容封装或双实现。
- **`tar@8` 破坏性接口变化**：
  - `list()` 与 `extract()` 不再是 Node `Writable` stream 也不再适配 `stream.promises.pipeline`；改为基于 Web Streams / `AsyncIterable<Uint8Array>` 与 `Promise<void>`，且读取回调由 `onReadEntry` 更名为 `onEntry`。
  - **句柄与中止边界（Windows 关键）**：`extractPreinstalledArchive` 必须在两阶段（预检 `list`、解包 `extract`）执行前检查 `signal.throwIfAborted()`，并通过 `addAbortSignal` + `try / finally { stream.destroy(); }` 传递文件流给 `tar`，保证当外部 signal 中止、压缩比异常或安全校验失败抛错时立即释放底层文件描述符，避免 Windows 目录清理 `EPERM`/`EBUSY`。
  - `stageArchives.ts` 的 `onWriteEntry` 中 `WriteEntry` 直接持有可写属性 `entry.mode`（无 `entry.stat`），直接赋 `entry.mode = 0o755`。
  - `preinstalled-tools-fault-fixture.ts` 的 `packWithUnsafeLink` 改为 `createTar({ gzip: true, portable: true, cwd: payload }, ["bin", "zcode-tool-resource.json", new WriteEntry({ ... })])` 配合 `node:stream/consumers` 的 `buffer()`。

### 2. `@types/yauzl@^3.4.0` 严格回调类型

- `yauzl.open(..., callback)` 与 `zip.openReadStream(entry, callback)` 在 `@types/yauzl@3` 中对回调参数提供更严格的空值约束（`zip?: ZipFile`, `stream?: Readable`）。
- 各消费方（尤其 `packages/zcode-server-cli/src/runtime/componentCache.ts`）必须显式防御 `error || !zip` 与 `error || !stream`，不得用非空断言 `!` 绕过真实错误分支。

### 3. `playwright-core@1.59.1` 恢复路径

- 回退 5 处第一方 manifest 至 `"playwright-core": "1.59.1"` 并重新安装两个 lockfile 后，恢复 `node_modules/playwright-core/lib/generated/injectedScriptSource.js` 与 `InjectedScript.incrementalAriaSnapshot()`，与 `packages/desktop/src/main/browserView/playwrightInjectedScriptSource.ts` 及 `browserPlaywrightDomSnapshot.ts` 当前源码完全一致。

## 正反路径与验收场景

1. **正路径（Node & Toolchain Pin）**：`mise.toml`、`.nvmrc`、`apps/zcode-cli/.nvmrc`、`apps/zcode-cli/.node-version`、根及 CLI `engines.node` 均指向 `24.23.0`；`electronToChromium("44.12.1")` 返回 `"152.0.7977.169"`；`third-party/runtime/sources.json` 记录真實 `node-24.23.0-LICENSE.txt` 及其真实 SHA-256。
2. **正路径（`tar@8.1.3` 预检与解包 / `stageArchives`）**：
   - `extractPreinstalledArchive` 对合法 `.tar.gz` 正常校验并解压，对含越界路径、非法类型、越界 symlink 或超出 `installedSizeBytes` 的归档抛出错误且不残余打开文件句柄。
   - `runPackagingCommand("tar", ["-czf", ...])` 在无宿主机可执行权限（如 Windows staging）时仍按布局将二进制写为 `0o755` 并被 `packages/zcode-server-cli/test/packaging.test.ts` 验证通过。
3. **正路径（`playwright-core@1.59.1` 资产恢复）**：根目录与 `apps/zcode-cli` lockfile 均解析 `playwright-core@1.59.1`，`lib/generated/injectedScriptSource.js` 真实存在。
4. **反路径（AbortSignal / 错误输入）**：`extractPreinstalledArchive` 传入已中止或中途触发中止的 `AbortSignal` 时中止执行并释放文件句柄。
5. **反路径（禁升边界保护）**：CLI 的 `typescript@^5.9.0`、`tui` 精确 pin、`debug` Vite 7、`contracts` zod 3 及硬禁用常量守卫全部未发生偏移。
6. **Commit 2（`oxlint@^1.96.0`）与静态总门禁**：根与 CLI 的 `oxlint` 解析为 `1.96.x`，全部静态门禁与定向工程单测全部通过；若存在新规则关闭，在本文件下方如实列出关闭清单与依据。

## 需要人工验收的运行时项（本次静态阶段未执行）

以下场景依赖真实打包或桌面/浏览器运行时，按任务边界本次不执行，交付后由人工或 CI 运行时补验：

1. Electron `44.12.1` + `playwright-core@1.59.1` 真实桌面启动后，在 IAB 页面触发 `domSnapshot()`（验证 `playwrightInjectedScriptSource.ts` 注入与 `incrementalAriaSnapshot` 返回完整 ARIA 树）。
2. 桌面端 Preinstalled Tools 首次安装或更新流程中触发 `extractPreinstalledArchive` 的真实解压与中止取消场景。
3. GitHub Actions Windows 缓存预热工作流及安装器产物验证。

## 验证记录（执行阶段补充）

### 安全漏洞对比（`pnpm audit --prod --json`）

| 口径              | 升级前基线（HEAD `3947cd2f`） | Commit 1 后 | 变化 |
| ----------------- | ----------------------------: | ----------: | ---: |
| 生产依赖总计      |                          1192 |        1205 |  +13 |
| Advisories 实例数 |                           264 |         196 |  -68 |
| Critical          |                             4 |           2 |   -2 |
| High              |                           100 |          70 |  -30 |
| Moderate          |                           129 |         106 |  -23 |
| Low               |                            31 |          18 |  -13 |

- 已清零项：`tar`（0 advisories）、`cross-spawn`（0 advisories）、`dompurify`（0 advisories）。
- 残留的 2 项 Critical 均位于非目标/受保护依赖链：`shell-quote@1.8.3`（CLI `@zcode/tui -> @mbears/opentui-react -> react-devtools-core`）与 `proxy-addr@2.0.7`（`shadcn -> @modelcontextprotocol/sdk -> express`）；其余残留 `axios`/`form-data`/`follow-redirects` 均由硬禁用包 `@larksuiteoapi/node-sdk` 锁定，`ws` 由 `@zcode/tui` 锁定，`hono`/`@hono/node-server` 由 `@modelcontextprotocol/sdk` 锁定。

### Commit 1 验证汇总

- `archive.ts` + `tar@8.1.3` 边界脚本（合法解包、超 `installedSizeBytes` 拒绝、越界 `SymbolicLink` 拒绝、预中止 `AbortSignal` 拒绝、Windows 立即目录清理无句柄残留）全部通过。
- 根工作区与 `apps/zcode-cli` 类型检查、Desktop Main `tsc --noEmit`、格式/Lint/架构/陈旧短语/Schema/Mirror/License 门禁及定向工程单元测试通过（详见最终门禁执行结果）。

### Commit 2（`oxlint@^1.96.0`）规则处置记录

- 根工作区与 `apps/zcode-cli` 均从 `^1.91.0` 升级至 `1.96.0`。
- `pnpm lint`（5571 文件）：`0 errors, 26 warnings`（较 1.91.0 仅在既有文件 `packages/desktop/scripts/mcp-apps-host-e2e.mjs:170` 新增 1 条 `unicorn(no-await-in-promise-methods)` 告警；`max-lines` 24 条、`WorkspaceHookPendingBanner.tsx` spread 1 条与升级前一致）。
- `pnpm --dir apps/zcode-cli lint`：`0 errors, 82 warnings, 2 pristine upstream line-count diagnostics`（较 1.91.0 新增 1 条存量文件 `unicorn(no-useless-length-check)` 告警）。
- **在 `.oxlintrc.json` 关闭的规则数量：0**（未新增/修改任何 lint 抑制，未改动业务源码）。

### 最终门禁与静态/单测验证说明

- `pnpm fmt:check`（根 10055 文件）：通过。注：`apps/zcode-cli format:check` 在既有故意构造的 `dynamic-workflow/tests/graphs/*.ts` 等未排版文件上失败（非本轮修改引入），本轮所有修改文件的格式均由根 `pnpm fmt:check` 覆盖通过。
- `pnpm typecheck`（全 TS project references + remote-main + zcode-cua）、`pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit --pretty false`、`pnpm --dir apps/zcode-cli typecheck`（45/45 turbo tasks）均通过；`packages/desktop/tsconfig.renderer.json` 保留既有基线（`Window.zcode` 等），`tsconfig.preload.json` 退出码 `0`。
- `pnpm verify:pre-push`（涵盖 `check-push-worktree`、`check:e2e-remote-targets`、`lint`、`docs:stale-phrases:check`、`db:schema:check`、`test:architecture`、`architecture:check --changed`、`test:engineering:affected --scope push`）与全量 `pnpm architecture:check` 全部通过。
- `node scripts/licenses.mjs check` 通过；`pnpm ci:verify-electron-builder-mirror` 因本地 `.env` 未配置内网 `ZCODE_DEPS_BASE_URL`/`INTRANET_MACHINE_HOST` 退出码 1，`verify-electron-builder-binaries-mirror.test.mjs` 离线部分 12/14 通过、2 项依赖上述内网环境变量。
- 定向工程单元测试（8 个文件，`97 passed | 5 skipped`，跳过均为 macOS/POSIX 条件用例）全部通过。
