# v4.2.0 dev 同步与定制适配

## 基线与交付

- 从 dev `0bf33460` 合入 main `82a618d4`（v4.2.0）；共同祖先为 `a4b44451`（v4.0.0）。
- 保留双方历史，拆分为两笔本地提交，仅本地 commit，不打 tag、不 push：
  1. **Commit 1**（`Merge main v4.2.0 into dev`）：解决全部 50 处合并冲突并保留既有 dev 守卫、工具链升级与性能优化（OpenAI Responses `: { forceReasoning: false }`、`systemPromptSettings`、`memoryRoot` 拆分、预装工具 15s 空闲退出、VS 2026 CMake 生成器与 ASAR 修复），根与 CLI 双工作区同步挂载 `patches/chokidar@4.0.3.patch`（`dev` 使用 pnpm 11 `pnpm-workspace.yaml` 布局），添加 `@ai-sdk/google@3.0.152` 并重新生成双方锁文件与第三方声明；同步修复 `usageStatsService.ts` 自动合并后 `getCodingPlanCredits` 在 `CODING_PLAN_DISABLED` 下的空指针问题，以及 `packages/desktop/src/host/index.ts` 将 `managedWorktreeRouter` 包入 `!REMOTE_WORKSPACE_DISABLED` 守卫。
  2. **Commit 2**：完成 v4.2.0 新增禁用域收口、Chrome 扩展桥延迟按需启停、SubagentsSection 回退 2 态 UI、三处 `AUTO_UPDATE_HARD_DISABLED` 跳过 `zcode-update-signature.exe` 构建与打包、全差异二次审计、静态消融与验证结果记录。
- 保留全部 dev 依赖与工具链升级（Node `24.23.0`、pnpm `11.27.1`、Electron `44.12.1`、`electron-builder@^26.18.1`、`electron-updater@^6.8.12`、React `19.3.1`、TS `6.0.3`、Vite `8.4.1`、Tailwind `4.3.5`、oxlint `^1.96.0`、MCP `2.4.0`、`ai@6.0.343`、`@ai-sdk/anthropic@3.0.146`、`@ai-sdk/openai@3.0.147`、`@ai-sdk/openai-compatible@2.0.96`、`zod@4.6.7`、第一方 OTel/ARMS 移除），仅同步接收 `@ai-sdk/google@3.0.152` 与 `patches/chokidar@4.0.3.patch`。
- 保持 SQLite 数据库与上游 v4.2.0 100% 兼容：接受纯加法可空迁移 `0011_task_unarchived_at`（`tasks-index.sqlite` 的 `tasks.unarchived_at`）与 `0027_session_owner_project_path`（CLI `db.sqlite` 的 `session` / `session_purge` `owner_project_path`），历史迁移与 checksum 逐字节不变，继续跳过 `OffPeakTaskRepo` 与 `0010_remote_task_ownership` 业务初始化。

## 产品规则与唯一所有者

- **编译期硬编码常量唯一表达**：仍由 `packages/shared/src/env.ts` 保持不变，不改用运行时环境变量。
- **Coding Plan Credits / 加油包硬禁用（`CODING_PLAN_DISABLED = true`、`REMOTE_ROLLOUT_DISABLED = true`）**：
  - `packages/services/src/usage-stats/usageStatsService.ts` 的 `getCodingPlanCredits` 在 `CODING_PLAN_DISABLED || !quotaProvider` 下直接返回 `{ generatedAt: Date.now(), balance: null, purchase: null }`；`bigmodelUsageQuotaProvider.ts` 保留同名常量纵深防御，阻止 `/api/biz/boosterPack/usage/remaining` 与 `/api/biz/boosterPack/products` 出网。
  - `packages/ui/src/hooks/useUsageEntitlement.ts` 的 `useCodingPlanCredits` 与 `packages/ui/src/v4/useV4SessionQuotaBanner.ts` 的 `useV4SessionQuotaBanner` 采用模块导出期编译期常量分派，零 hook、零 `clientConfigService.getSnapshot({ forceRefresh: true })`、零 `window.addEventListener("focus")` 监听。
  - `packages/ui/src/v4/SessionPane.tsx` 对 `<ConversationQuotaBanner>` 增加 `!CODING_PLAN_DISABLED` 挂载守卫，禁用态不再无条件挂载横幅与 `IntersectionObserver`。
- **新增遥测硬禁用（`ZCODE_TELEMETRY_ENABLED = false`）**：
  - `apps/zcode-cli/packages/bootstrap/src/zcode-protocol/v4-bridge.ts` 的 `emitTurnFailureTelemetry` 源头返回；`packages/services/src/zcode-agent/zcodeAgentService.ts` 接收 `V4_NOTIFICATIONS.turnFailureTelemetry` 时源头返回。
  - `packages/ui/src/lib/appTelemetry.ts` 的 `markOAuthLoginAttemptStarted` 与 `reportOAuthLoginResult`（`app_login_result`）源头返回，不写模块级尝试计时也不触发上报路径。
- **反馈模型上下文跟踪硬禁用（`ZCODE_VENDOR_ACTIONS_DISABLED = true`）**：
  - `packages/ui/src/feedback/feedbackSubmitModelContext.ts` 的 `publishFeedbackSessionModel` 源头返回；`packages/ui/src/v4/SessionPane.tsx` 跳过 `resolveProviderLabel` 渲染计算并在两处反馈上下文 `useEffect` 内源头返回，避免会话/模型切换或卸载时维护模块级 Map。
- **远程 worktree router 与手机端一键更新收口（`REMOTE_WORKSPACE_DISABLED = true`、`PHONE_REMOTE_DISABLED = true`）**：
  - `packages/desktop/src/host/index.ts` 将 `createManagedWorktreeRouter`、`syncSources()` 与 `forgetSource()` 留在 `!REMOTE_WORKSPACE_DISABLED` 守卫内，`IManagedWorktreeService` 保持使用本机 `localManagedWorktrees`；`remoteProjectConnection.updateHost` 入口补齐显式 `REMOTE_WORKSPACE_DISABLED || PHONE_REMOTE_DISABLED` 拒绝守卫。
- **Subagents 模型默认值迁移与 Settings UI（`CODING_PLAN_DISABLED = true`）**：
  - 保留 `packages/shared/src/subagent-state-migration.ts` 的 `BUILT_IN_MODEL_DEFAULTS_REVISION = 1` 一次性迁移语义不变。
  - `packages/ui/src/settings/SubagentsSection.tsx` 在 `CODING_PLAN_DISABLED = true` 下收口内置子代理选择器回原 2 态（`Inherit default` + 具体模型），隐藏仅面向 Coding Plan 的「跟随主模型（follow-main）」选项及专属提示气泡。
- **桌面自动更新构建与打包按需跳过 `zcode-update-signature.exe`（`AUTO_UPDATE_HARD_DISABLED = true`）**：
  - 运行时继续由 `packages/desktop/src/main/autoUpdater.ts` `AUTO_UPDATE_HARD_DISABLED = true` 全盘禁用（含 v4.2.0 `verifyWindowsUpdateInstaller`）。
  - 构建与打包通过三处同决策常量跳过 v4.2.0 新增的 `zcode-update-signature.exe` 编译、staging 与打包验签/签名：
    1. `packages/desktop/package.json`：`prepare:windows-runtime-host` 移除 `--with-update-signature` 参数。
    2. `packages/desktop/scripts/ensure-local-runtime-assets.mjs`：新增 `AUTO_UPDATE_HARD_DISABLED = true`，传 `withUpdateSignature: !AUTO_UPDATE_HARD_DISABLED`。
    3. `packages/desktop/electron-builder.config.js`：新增 `AUTO_UPDATE_HARD_DISABLED = true`，守卫 `WINDOWS_UPDATE_SIGNATURE` 的 `extraResources`、`afterPack:assertWindowsUpdateSignature`、`afterPack:signWindowsUpdateSignature` 与 `afterSign:assertSignedWindowsUpdateSignature`。
  - 保留 `zcode-runtime-host.exe`、`zcode-installer-process-helper.exe`、`electron-updater` / `publish` / `writeWindowsUpdatePublisher` / `update-signature.cpp`（手动 `--with-update-signature` 仍兼容）。
- **系统“用 ZCode 打开”文件关联**：完整保留上游 26 类非默认附件 Viewer 关联。
- **Chrome 扩展桥（`chrome-extension-bridge`，127.0.0.1:47821–47824）按需延迟启停**：
  - **状态所有者**：Desktop Main 唯一持有 `chromeExtensionBrowserBridge`（Server 端口 + `ChromeExtensionBrowserBackend` 连接与 tab 归属）与串行化生命周期队列；`<appConfigDir>/browser-extension/manifest.json` 的读取统一经 `hasInstalledChromeExtension()`。
  - **冷启动**：在主 `app.whenReady()` 内且已读取 `bootstrapSettings`、完成 `setDataBaseDir(...)` 之后（修复上游原本在 `setDataBaseDir` 之前异步执行 `syncChromeExtensionDirectory` 的时序竞态），仅当 `!ZCODE_E2E_RUN_ID` 且 `(browserUseDefaultBrowser !== "iab" || await hasInstalledChromeExtension())` 时调用 `ensureChromeExtensionBridgeStarted({ syncInstalledDirectory: true })`；否则 0 端口监听、0 磁盘同步。
  - **按需唤醒与并发串行化**：`ChromeExtensionBridgeServer` 通过串行生命周期队列执行 `start()` / `close()`（并在 `close()` 时调用 `closeIdleConnections?.()` / `closeAllConnections?.()`）；`ChromeExtensionBrowserBridge` 在同一队列语义下保护 `backend.close()` + `server.close()`；`chromeExtensionIpc.ts` 的 `GetChromeExtensionBridgeStatus`、`OpenChromeExtensionDirectory` 与 `OpenBrowserExtensionsPage` 统一 `await ensureStarted?.()` 后再读状态；`syncImmediateAppSettings` 在 `browserUseDefaultBrowser` 切到 `"chrome"` / `"edge"` 时触发 `ensureChromeExtensionBridgeStarted({ syncInstalledDirectory: true })`。
  - **切回 `"iab"` 释放策略**：`maybeCloseChromeExtensionBridgeIfUnused()` 仅在 `descriptors().length === 0 && !(await hasInstalledChromeExtension())` 时关闭并释放端口；若已连接浏览器或已安装扩展则继续监听。

```mermaid
sequenceDiagram
    participant App as Desktop Main
    participant Settings as setting.json / IPC
    participant Disk as browser-extension/manifest.json
    participant Bridge as ChromeExtensionBrowserBridge
    App->>Settings: whenReady -> mainSettingService.get() + setDataBaseDir()
    alt browserUseDefaultBrowser != "iab" OR hasInstalledChromeExtension()
        App->>Bridge: ensureChromeExtensionBridgeStarted({ syncInstalledDirectory: true })
        Bridge->>Disk: syncChromeExtensionDirectory({ onlyIfInstalled: true })
    else default "iab" AND not installed
        Note over App,Bridge: 冷启动零端口监听、零目录同步
    end
    Settings->>App: SyncAppSettings / GetBridgeStatus / OpenExtensionDir / OpenExtensionsPage
    App->>Bridge: await ensureChromeExtensionBridgeStarted() (serialized mutex)
    Settings->>App: browserUseDefaultBrowser = "iab"
    App->>Disk: check descriptors().length === 0 && !hasInstalledChromeExtension()
    alt unused and not installed
        App->>Bridge: close() + closeIdle/AllConnections()
    else connected or installed
        Note over Bridge: 继续监听以响应后续浏览器命令
    end
```

## 验收场景（人工与静态边界）

仅执行静态检查、受影响工程测试（跳过真实触发 CMake/MSVC 编译的测试）及 CLI 定向回归；以下运行时场景留作人工验收清单：

1. **Chrome 扩展桥冷启动与延迟启停**：
   - 保持默认 `"iab"` 且数据目录下无 `browser-extension/manifest.json` 启动应用：系统端口不存在 `127.0.0.1:47821–47824` 监听。
   - 打开「设置 → 浏览器控制」将默认浏览器切换为 Chrome 或 Edge：桥立即启动监听，连接状态行不误报「端口被占用」，点击「打开扩展文件夹」可同步并打开目录。
   - 在未安装扩展且未连接 Chrome 的状态下切回「内置浏览器（`iab`）」：端口释放关闭；若已在 Chrome 加载过扩展（存在 `manifest.json`）或仍保持连接时切回 `"iab"`，端口保持监听以便后续命令按需使用。
2. **Coding Plan Credits / Telemetry / Feedback Context 静默验证**：
   - 打开任意新旧会话、切换模型、焦点切换及 OAuth 失败/取消路径：无 `/api/biz/boosterPack/*`、`/api/v1/client/configs` 网络请求，无 `<ConversationQuotaBanner>` 挂载，无 `turnFailureTelemetry` / `app_login_result` 上报。
3. **Subagents 设置页**：
   - 打开「设置 → 子智能体」查看内置 `general-purpose` / `Explore` 模型下拉：仅展示「默认」与已配置自定义模型，不展示「跟随主模型」选项与 Coding Plan 提示气泡。
4. **数据库向后/向前兼容**：
   - 打开含旧 `off_peak_tasks` 行与历史任务的数据库：`0011_task_unarchived_at` 与 `0027_session_owner_project_path` 正常增量升级，历史行不被修改。

## 验证结果与静态消融结论

### 静态消融与合入残留收口（Commit 2）

- **`chromeExtensionBridgeServer.ts` 与 `chromeExtension/index.ts` 双层串行队列保留原因**：`rg` 核对确认 `packages/desktop/scripts/chrome-extension-bridge-smoke.ts` 直接实例化 `ChromeExtensionBridgeServer` 而不经 `chromeExtension/index.ts`，故类内 `#runSerialized`（含 `closeIdleConnections?.()` / `closeAllConnections?.()`）必须保留以保护直接调用方；同时 `chromeExtension/index.ts` 保留 `runSerialized`，使 `backend.close()` 与 `server.close()` 原子串行，避免并发 `start()` 与关闭交错。
- **`main/index.ts` 设置代数守卫 `chromeExtensionSettingsGeneration`**：按 `patch.browserUseDefaultBrowser` 的 `"chrome"`/`"edge"` 与 `"iab"` 变化递增整数代数，在 `maybeCloseChromeExtensionBridgeIfUnused` 异步读取 `hasInstalledChromeExtension()` 返回后复核代数，防止用户快速切回外部浏览器时被滞后关闭动作误关。
- **`.mjs` `AUTO_UPDATE_HARD_DISABLED = true` 局部常量**：遵循 `AGENTS.md` 硬禁用常量约定落在 `ensure-local-runtime-assets.mjs` 与 `electron-builder.config.js`，保留 `WINDOWS_UPDATE_SIGNATURE`、`windowsUpdateSignatureFilename` 与 `verifyRuntimeHostPe` 在 `!AUTO_UPDATE_HARD_DISABLED` 分支内的既有引用，不引入运行时环境变量或跨脚本文件解析。
- **`SessionPane.tsx` 与 `feedbackSubmitModelContext.ts` 双层守卫**：`SessionPane.tsx` 在渲染期跳过 `resolveProviderLabel` 并短路两处反馈上下文 `useEffect`（避免构造负载对象），`feedbackSubmitModelContext.ts` 的 `publishFeedbackSessionModel` 入口守卫覆盖全部潜在直接调用方；`useUsageEntitlement.ts` 与 `useV4SessionQuotaBanner.ts` 各保留局部模块级空操作常量并使用模块导出期常量分派，避免违反 `react/rules-of-hooks` 或跨文件耦合辅助函数。
- **Commit 1 合入残留与工程同步**：清理 `UpdateStatusDialogController.tsx:258` 重复 `const updateStateKind`、`CodingPlanEmbeddedWebviewDialog.tsx:277` 已删除 `userId` 依赖、`server-operations.ts` 未使用导入 `createProtocolLogger` / `protocolTraceFromTraceContext`；在 `.oxlintrc.json` 将上游 `conversationSharePublicProjection.ts`（806 行）加入存量 `max-lines: warn` 列表（保持上游文件零改动）；运行 `pnpm fmt` 对齐代码与文档格式，运行 `node scripts/licenses.mjs notices` 同步 `packages/desktop/package.json` 改动后的 `third-party/inventory.json` 校验哈希。
- **Commit 2 代码类净改动统计**（`packages/`、`apps/`、`.oxlintrc.json`）：27 个文件 `+309 / -127`（含 `oxfmt` 对 4 个既有样式、源码与测试文件的格式调整；不含文档及 `third-party/inventory.json`）。

### 最新验证结果

- **不执行项**：按要求跳过桌面端正式打包（`bundle:desktop` / `electron-builder`）、E2E 套件以及会触发真实 CMake/MSVC 编译的 `packages/desktop/test/preinstalledEntryShim.test.ts` 与 `scripts/test/windows-update-signature.test.mjs`。
- **静态与治理门禁**：
  - `pnpm typecheck && pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit`：**通过**（exit 0）。
  - `pnpm lint`：**通过**（exit 0，0 errors；仅存上游 `useUsageEntitlement.ts:587` 既有 `exhaustive-deps` 告警 3 条；`CodingPlanEmbeddedWebviewDialog.tsx:277` 合入告警已消除，本次改动引入的 React Hooks 诊断为 0）。
  - `pnpm --dir apps/zcode-cli run lint`：**通过**（exit 0，0 errors，82 warnings，2 项原样上游行数诊断）。
  - `pnpm fmt:check`：**通过**（exit 0，10274 files）。
  - `pnpm architecture:check --changed`：**通过**（exit 0，`violations: 0, baseline: 0, new: 0`）。
  - `pnpm run db:schema:check`：**通过**（`sqlite-schema-contract.test.mjs` 8/8 通过；Desktop 与 CLI 两份 SQLite baseline schema 兼容）。
  - `pnpm run docs:stale-phrases:check`：**通过**（2376 files 无失效短语）。
  - `pnpm run audit:conversation-session-coverage`：**通过**（195 cases，192 accepted，0 undefined；559 admitted，0 rejected）。
  - `node scripts/licenses.mjs notices && node scripts/licenses.mjs check`：**通过**（2367 个实装包，10 项构建依赖复核，19 项既有限制）。
  - `git diff --check`：**通过**（exit 0）。
  - `pnpm run test:git-invocation`：**10/22 通过，12 项失败**（全部为未改动上游 `scripts/test/git-product-invocation.test.ts` 在 Windows 下向 `global.gitconfig`/`included.gitconfig` 写入未转义 `\` 路径导致 `fatal: bad config line 2`；10 项纯函数与 fail-closed 断言均通过）。
- **受影响工程与 Node 测试**：
  - `pnpm test:engineering packages/desktop/test/electronBuilderSecurity.test.ts packages/desktop/test/electronBuilderLinuxPackageTargets.test.ts packages/desktop/test/preinstalledEntryShimBuild.test.ts packages/desktop/test/e2eWindowsRuntimeHostPreflight.test.ts packages/desktop/test/desktop-native-package-policy.test.ts packages/desktop/test/desktopProductIdentity.test.ts`：**6/6 文件通过（53/53 用例）**。
  - `node --test scripts/test/windows-runtime-host-build.test.mjs scripts/test/bootstrap-patched-dependencies.test.mjs scripts/test/builtin-provider-*.test.mjs`（5 份 built-in provider 配置测试）：**41/41 通过**。
  - `node --import tsx --test scripts/test/worktree-lifecycle.test.ts scripts/test/worktree-purge-admission.test.ts`（刷新 CLI `dist/` 后）：**6/6 执行通过**（1 项既有 `# SKIP`）。
- **CLI `tsc` 产物刷新与定向 Vitest**：
  - `pnpm --dir apps/zcode-cli exec turbo run build --filter=@zcode/bootstrap --filter=@zcode/adapters --filter=@zcode/core`：**15/15 任务通过**（仅运行 `tsc` 与纯 JS 脚本）。
  - `@zcode/adapters`：`model-execution.test.ts` **34/34 通过**、`chokidar-patch.test.ts` **2/2 通过**；`plugins.test.ts` 112/116 通过（1 skip，3 项 Windows 文件系统/代理键大小写环境差异）。
  - `@zcode/core`：`runtime-memory.test.ts` 与 `context-builder.test.ts` 共 59/71 通过（`runtime-memory` 1 项 Windows `\` 路径分隔符断言差异；`context-builder` 11 项为既有 `dev` 定制系统提示词正文及未同步上游测试断言，`systemPromptSettings` 与 `memoryRoot` 新增测试全通过）。
  - `@zcode/bootstrap`：`telemetry-bootstrap.test.ts` **1/1 通过**、`subagent-state-defaults-revision.test.ts` **5/5 通过**、`v4-gateway.test.ts` **114/114 通过**；`zcode-protocol-telemetry-lifecycle.test.ts` 10/11 通过（1 项因 `dev` 保持 `MEMORY_DIAGNOSTICS_ENABLED = false` 停发 `process/mcpResourceSamples`）；`plugins.test.ts` 55/59 通过（4 项均为 Windows 权限位/路径斜杠/`plugin-secrets.json` 键格式差异）。
