# v4.0.0 dev 同步与定制适配

## 基线与交付

- 从 dev `89c24337` 合入 main `a4b44451`（v4.0.0）；共同祖先为 `fec97590`（v3.18.2）。
- 保留双方历史，拆分为两笔本地提交，仅本地 commit，不打 tag、不 push：
  1. **Commit 1**（`Merge main v4.0.0 into dev`）：解决全部 57 处合并冲突并保留既有 dev 守卫、工具链升级与性能优化，对齐 `zod@4.6.7` / `yauzl@^3.4.0`，同步根与 CLI 锁文件并重新生成第三方声明。
  2. **Commit 2**：完成 v4.0.0 定制收口、移除 `/api/v1/client/configs` 远端拉取与 60s 内置同步定时器、仅保留自定义 API 供应商入口、Help 菜单与自动更新静默死按钮收口、新增禁用域泄漏防护、预装工具 Windows VS 2026 / ASAR 扫描适配、静态消融与规格更新。
- 保留 dev 工具链升级（Node `24.22.2`、pnpm `11.27.1`、Electron `44.11.3`、React `19.3.1`、TS `6.0.3`、oxlint `^1.91.0`、MCP `2.4.0`、`zod@4.6.7`、`yauzl@^3.4.0`）与第一方 OTel/ARMS 移除；接收 v4.0.0 新依赖（`chokidar@4.0.3`、`tar@7.5.13`、`@radix-ui/react-roving-focus`、`tar-stream`、`unbzip2-stream`）。
- 保持 SQLite 数据库与上游 v4.0.0 100% 兼容：`tasks-index.sqlite` 无 schema 或迁移改动；CLI `db.sqlite` 接收新增 Dynamic Workflow 索引迁移 `0026_dwf_run_parent_session_index`；保留 `off_peak_tasks` 与 `0010_remote_task_ownership` 启动守卫及既有历史迁移校验值。

## 产品规则与唯一所有者

- **编译期硬编码常量唯一表达**：仍由 `packages/shared/src/env.ts` 统一声明，新增 `BUILTIN_PROVIDER_TEMPLATES_DISABLED = true`；扩展 `REMOTE_ROLLOUT_DISABLED = true` 覆盖全部 `/api/v1/client/configs` 远端请求与内置供应商 CDN 刷新。
- **彻底关闭 `/api/v1/client/configs` 与 60s 内置目录定时同步**：
  - 不再把 `/api/v1/client/configs` (`builtin_provider_config_json`) 列为在线目录例外。
  - `clientConfigService.getSnapshot()` 在 `REMOTE_ROLLOUT_DISABLED` 下直接返回空快照 `{ pluginStoreOrder: null, zsrcUrl: null, uiPluginRecommendations: [], draftModelMigration: null }`，零 HTTP 请求、不读取旧 `zcodejwttoken`、不创建定时器。
  - Renderer 消费方在源头短路：`useDraftConfigControl`（`draftModelMigration`）、`usePluginStoreOrder`（回退本地默认排序）、`useUiPluginRecommendations`（展示空推荐态）、`useVulnerabilityReportUrl`（不请求 `zsrcUrl`）。
  - Host（`packages/services/src/node.ts`）与独立 CLI（`process-provider-registry-runtime.ts`）在 `REMOTE_ROLLOUT_DISABLED` 下不装配 `zcodeBuiltinEnvironment` / `zcodeBuiltinRemote`，传递 `watch: false` 仅以只读方式加载随包静态 `config/provider/zcode-builtin.json`（保证自定义 API 的 `modelMatch: ".*"` 系统必填规则与已保存旧配置兼容）；`ProviderRuntime` 在未传 `accountSource`（`CODING_PLAN_DISABLED`）时不注册 `onDidCheckZCodeBuiltin`，保证 `NodeProviderConfigRuntime.#checkTimer` 60s `setInterval` 永不创建。
  - `fetchZCodeBuiltinRemoteRelease` 与 `createClientConfigService` 的 `resolveZcodeJwtToken` 在 `CODING_PLAN_DISABLED` 下返回 `undefined`。
  - `codingPlanSubscriptionService` 补齐 `getBillingDiscount`、`getManualClaimPlanPreviews`、`claimManualPlan`、`getRequestVerificationConfig`、`getForceUpdateConfig` 至禁用方法表；`SessionPane` / `useCodingPlanBillingDiscountFromService` 在 `CODING_PLAN_DISABLED` 下源头短路，消除每页挂载时的 `/api/v1/client/configs` 泄漏。
- **添加供应商仅保留自定义 API（`BUILTIN_PROVIDER_TEMPLATES_DISABLED = true`）**：
  - 隐藏全部 34 个内置模板（含 4 个智谱/Z.ai 官方模板与 30 个第三方模板）。
  - 在 `ModelProviderSection.tsx` 点击顶栏或空态「添加供应商」时直接调用 `handleCreateProvider` 创建 `standard-personal` 自定义供应商并进入内联编辑卡片（含 `creatingProvider` 防重与 `@/components/ui/toast.js` warning 提示）；刷新按钮在 `CODING_PLAN_DISABLED` 下跳过 `oauthService.refreshAccountProfile()`。
  - `ProviderTemplatePicker.tsx` 源码保留供同步上游，同时加入 `BUILTIN_PROVIDER_TEMPLATES_DISABLED` 与 `OFFICIAL_PROVIDER_TEMPLATE_IDS` 双层过滤作纵深防御。
- **预装工具（`preinstalled-tools`）与打包适配**：
  - 按上游默认保留 `packages/desktop/src/preinstalled-tools/*`（`utilityProcess`、`preinstalledToolsAutoInstall ?? true`、纯 CDN `https://cdn-zcode.z.ai/zcode/preinstalled-tools` 校验下载，无 OAuth/Device-MID），作为显式文档运行工具 CDN 例外登记在 `spec/vendor-disable.md`。
  - 适配 Windows CI 与 ASAR 打包：`build-windows-preinstalled-entry-shim.mjs` 使用 `scripts/windows-visual-studio.mjs` 动态选择 VS 2026/2022 生成器（并同步 `preinstalledEntryShimBuild.test.ts` fixture 拷贝清单与 `.github/workflows/warm-windows-caches.yml` 路径）；`packaged-runtime-imports.mjs` 将 `preinstalled-tools` 纳入扫描与缺失门禁。
- **官方插件市场 CDN 保留**：`zcode-plugins-official` 保持手动刷新/下载可见，自动刷新仍由 `MARKETPLACE_AUTO_REFRESH_DISABLED = true` 关闭；`claude-plugins-official` 保持普通个人源；`useOAuth.ts` 补齐 `activeProviderReadFailed: false` 并在 `PluginStorePage.tsx` 源头短路 `usePluginLoginRegion` 返回 `{ region: "none", pending: false }`。
- **Help 菜单、反馈与自动更新静默死按钮**：
  - 产品文档、用户社群（QuickPick 仍由 `CanOpenCommunity = false` 隐藏）、问题上报、原生「更新日志」（跳过 `resolveCurrentZCodeEndpointOrigin`）、给产品提需求（`feedbackStore` 全动作短路且 `App.tsx` 不挂载 `<FeedbackHost>`）、检查更新（`autoUpdater.ts` `checkForUpdateMenuClick` 与 `useDesktopUpdateMenu.ts` 静默返回，取消 `dev-skipped` toast 与无效 IPC）统一为静默死按钮；提交漏洞在 `useVulnerabilityReportUrl` 短路并保持自然隐藏。
  - 纯本地诊断工具（导出日志、复制设备 MID、资源管理器、预装工具、关于 ZCode、清除所有数据、DevTools、本地开发 stdio tap）保持可用。
- **接收纯本地 v4.0.0 能力并收口新增禁用域泄漏**：
  - 接收全平台凭据私有文件回退与钥匙串不可用自动备份重置（Main 启动剥离 `ZCODE_CREDENTIALS_FILE`）、`agentAlwaysBackgroundEnabled` 默认 `true`、`totalTokensReminderEnabled` 默认 `false`、`replyLanguage`、Composer 4 胶囊状态栏、`chokidar@4.0.3` 会话级引用计数 MCP/Skill 监听、`WaitForMcpServers`、工作区插件目录信任、工作区 Hook 脚本摘要校验、崩溃重启与导航/可执行打开守卫。
  - 新增泄漏源头收口：`apps/zcode-cli/packages/adapters/src/plugins/discovery/index.ts` 提供统一 `isDisabledPlugin` 供 `plugins/index.ts` 与 `live-inventory.ts` 过滤 `zcode-site`（`ZCODE_SITES_DISABLED`）；`ProjectDirectoryProvider.tsx` / `useProjectDisplayOrderSync.ts` 与 `host/index.ts` 按 `PHONE_REMOTE_DISABLED` 守卫项目排序同步；`useComposerConnectionSwitch.ts` 按 `REMOTE_WORKSPACE_DISABLED` 守卫 `providerProvisioningStatusService`；`ShortcutSettingsSection.tsx` / `useVoiceInputShortcut.ts` 按 `CODING_PLAN_DISABLED` 隐藏/短路 `toggleVoiceInput`；`V4InteractionDialogs.tsx`（`permissionPromptShownClock`）、`SessionPane.tsx`（`conversationRewindTelemetry`）、`v4-bridge.ts`（`turnAdmissionTelemetry`）与 `zcodeAgentService.ts`（`plugin.discovery`）按 `ZCODE_TELEMETRY_ENABLED` 源头守卫。

```mermaid
sequenceDiagram
    participant UI as 设置/草稿/商店 UI
    participant Svc as Host Services (REMOTE_ROLLOUT_DISABLED)
    participant Local as 本地静态 zcode-builtin.json & provider_config.json
    UI->>Svc: 读配置/草稿迁移/商店排序/折扣
    Svc-->>UI: 源头短路返回空快照或中性值（零网络、不读 JWT）
    Svc->>Local: 只读加载静态规则（watch: false，无 #checkTimer 定时器）
    Local-->>Svc: 提供 modelMatch ".*" 必填协议叶节点与旧模板兼容
    UI->>Svc: 点击「添加供应商」
    Svc->>Local: 直接创建自定义 standard-personal 供应商并写入 provider_config.json
```

## 验收场景（人工与静态边界）

仅运行静态检查与允许的工程/CLI 回归（明确跳过真实触发 CMake/MSVC 编译的 `preinstalledEntryShim.test.ts`、应用打包及 E2E）；以下运行时场景留作人工验收清单：

1. 冷启动桌面应用与打开新草稿、进入插件商店/侧栏/Help 菜单：网络抓包中不出现 `/api/v1/client/configs`、`/api/v1/coding-plan/*`、`zcode-site` 或官方鉴权请求；不创建 60s `NodeProviderConfigRuntime.#checkTimer`；商店列表保留本地默认排序且全部区域插件可见。
2. 进入设置「模型供应商」，点击顶栏或空态「添加供应商」：不弹出 34 个内置模板选择页，直接创建一个自定义 `standard-personal` 供应商并停留在自定义 API 编辑卡片；配置任意第三方 API Key 并添加模型能正常通过校验并对话；历史已保存的旧模板配置仍可读取执行。
3. 打开 Help 下拉菜单与原生菜单：文档、社群、问题上报、给产品提需求、检查更新、更新日志点击均无弹窗、无 toast、无网络、无 1s RPC 超时日志；提交漏洞不显示且无请求；导出日志、复制设备 MID、资源管理器、预装工具与关于窗口正常打开。
4. 旧库迁移兼容：打开包含历史 `off_peak_tasks` 行与旧 `dwf_run` 的数据库，CLI 自动应用 `0026_dwf_run_parent_session_index`，不触动旧 `off_peak_tasks` 与 `0010_remote_task_ownership` 业务行。
5. 预装工具：Help → 预装工具正常显示与管理 Python/qpdf/Pandoc/Poppler/LibreOffice，可下载自 `https://cdn-zcode.z.ai/zcode/preinstalled-tools` 并校验 SHA-256。

## 验证结果与静态消融结论

### 实测验证结果（2026-12-05，Node 24.22.3 / pnpm 11.27.1）

- **代码格式化**：已补全全仓库根 `pnpm fmt` 格式化与 `pnpm fmt:check` 全绿通过（因 [`.oxfmtrc.json`](../.oxfmtrc.json) 已将 `audit-conversation-session-case-coverage.mjs` 自动生成的 6 份 `docs/testing/conversation-session-*` 决策文档加入 `ignorePatterns`，保证与覆盖率审计完全兼容）；CLI 侧我们改动过的源码文件（`plugins/discovery/index.ts`、`plugins/index.ts`）通过 `apps/zcode-cli` `oxfmt --check`（上游既有未格式化的 `bootstrap/tests/plugins.test.ts` 因整文件格式化会改动 122 行无关上游文本而回退保持原样）。
- **类型检查**：`pnpm typecheck` 与 `pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit` 均以退出码 0 通过（0 error）。
- **静态 Lint 与 React Hooks**：
  - 根 `pnpm lint`（`oxlint` + `session-control-boundary` + `check-document-libreoffice` + `check-document-python`）以退出码 0 通过：扫描 5571 个文件，0 error，25 条存量 warning（`eslint(max-lines)` 与 `WorkspaceHookPendingBanner.tsx`），其中 `react/exhaustive-deps` 与 `react/rules-of-hooks` 均为 0 诊断。
  - CLI `pnpm --dir apps/zcode-cli run lint` 以退出码 0 通过：0 error、81 条存量 warning（含未改动的 `@zcode/office-runtime` / `@zcode/tui` 存量 12 条 `exhaustive-deps`）、2 项原样上游 `max-lines` 存量。
- **架构治理**：`pnpm architecture:check --changed`（`merge-base origin/dev`）与 `node scripts/architecture/architecture-check.mjs check --changed --base 89c24337` 均报告 `violations: 0`；`pnpm run test:architecture` 62 项通过 61 项，1 项（Windows 文件模式权限检测）按平台 SKIP。
- **数据库兼容与 Git 调用隔离**：`pnpm run db:schema:check` 通过（`sqlite-schema-contract.test.mjs` 8/8 通过，`schema.baseline.sql` 在 `project-storage` 与 CLI `session-store` 均兼容）；`pnpm run test:git-invocation` 10/10 通过。
- **文档、许可证与用例审计**：`pnpm run docs:stale-phrases:check` 通过（2364 文件 0 过时短语）；`pnpm run check:e2e-remote-targets` 跳过（私有队列缺失）；`node scripts/licenses.mjs check` 通过（2367 个实装包，含 10 项构建依赖与 `third-party/README.md` 已登记的 19 项材料核验限制；Commit 1 已通过 `node scripts/licenses.mjs notices` 刷新声明）；同步 6 份派生决策文档后，`pnpm run audit:conversation-session-coverage` 通过（195 cases / 192 accepted，6 份生成文档 0 stale / 0 missing）。
- **工程回归（Vitest engineering，共 7 个目标文件）**：全部通过（47 passed，1 skipped `isWindows`，0 failed），覆盖 `preinstalledEntryShimBuild.test.ts`（7/7）、`preinstalled-tools/catalog.test.ts`（11/11）、`tsupChunkIsolation.test.ts`（15/15）、`check-document-python.test.ts`（10/10）、`run-production-build.test.ts`（2 passed, 1 skipped）、`check-document-libreoffice.test.ts`（1/1）、`audit-conversation-session-json-out.test.mjs`（1/1）。明确跳过触发原生 CMake/MSVC 编译的 `packages/desktop/test/preinstalledEntryShim.test.ts`。
- **CLI Vitest 定向回归（2026-12-06 经用户批准在 Windows 上仅用 `tsc` 刷新 8 个 CLI 工作区包被 Git 忽略的 `dist/`：`shared-types`、`contracts`、`dynamic-workflow`、`dynamic-workflow-runtime`、`i18n`、`telemetry`、`core`、`adapters`，未运行生成器、打包、原生编译、应用构建与 E2E）**：
  - `@zcode/adapters` `credential-security.test.ts`（31/31）与 `credential-security-desktop-fallback.test.ts`（23/23）共 54/54 通过。
  - `@zcode/adapters` `plugins.test.ts`：`dist/` 刷新后 `accepts a user-added marketplace that declares the Claude official id` 转为通过；剩余 2 项确定性上游 Windows/POSIX 用例差异（`avoids reads for missing materials and detects later creation` 第 316 行期望 `ENOTDIR` 而 Windows 返回 `ENOENT`，`helpers.ts` 源码本身已同时接纳两者；`injects explicit ZCode proxy env into marketplace Git commands` 第 1000 行未指定 `platform: "linux"`，而 `subprocess-env.ts` 在 `win32` 下大小写不敏感删键使小写键覆盖大写键）以及最多 4 项上游原样 `PluginMaterialCache` 用例受 Windows NTFS 时钟粒度抖动影响（`helpers.ts` 相对 `89c24337` 与 `a4b44451` 零改动，本机 100 次连续写/建目录实测同 `(size, mtimeNs, ctimeNs)` 概率分别为 97/100 与 98/100：`uses directory absence...`、`keeps real checks...`、`parses once...`、`discards material read...`；三文件合跑 `plugins.test.ts` 110 passed / 1 skipped / 5 failed，合计 164 passed / 1 skipped / 5 failed；单文件独跑 `plugins.test.ts` 113 passed / 1 skipped / 2 failed）。上述均属上游 `a4b44451` 原样测试/平台假设，按要求未作修改。
  - `@zcode/bootstrap` `plugins.test.ts`：`dist/` 刷新后此前 45 项 `resolvePluginSecretsPath is not a function` 全部消除；将 `keeps official marketplace projection when User declares a reserved id` 的硬编码 `pluginCount: 16` 修正为 `OFFICIAL_PLUGIN_DEFINITIONS.filter((definition) => definition.name !== OFFICIAL_NODE_REPL_HOST_PLUGIN_NAME).length`（`15`，与 `ZCODE_SITES_DISABLED` 剔除 `zcode-site` 及 `countVisibleMarketplacePlugins` 排除 `node-repl-host` 一致）后该项通过；最终 55 passed、4 failed（共 59），其余 4 项均为未改动上游 Windows/POSIX 测试假设（`preserves hook executable mode...` 第 1899 行在 NTFS 断言 `mode & 0o111`；`projects bundled iOS/Android simulator...` 第 2016/2113 行用 `join()` `\` 对比 `/` 路径；`persists sensitive plugin options...` 第 2257 行用原始 `workspaces[root]` 索引 `normalizePluginConfigPathForComparison` 规范化后的小写 `/` 键），按要求未作修改。
- **未执行项**：未执行生成器（`generate-libs.mjs`）、`vite`/`scripts/build.mjs`/SEA 打包、`pnpm build`、原生编译（含 `preinstalledEntryShim.test.ts`）、应用打包、全部 E2E 测试，以及 `git tag` / `git push`。

### 静态消融结论与净变更

- **UI 设置与导入清理**：消融排查修复 `ModelProviderSection.tsx` 导入合并时遗漏的 `Button` 导入，明确自定义供应商创建失败复用 `@/components/ui/toast.js` warning 通道而非新增依赖或第二套提示组件；保留 `ProviderTemplatePicker.tsx` 内双重过滤作为组件边界纵深防御。
- **编译期 Hook 消融（`useProjectDisplayOrderSync.ts`）**：将原本仅在 `useEffect` 内部提前 return 的 `PHONE_REMOTE_DISABLED` 检查提升为与 `usePluginStoreOrder` / `useVulnerabilityReportUrl` / `useVoiceInputShortcut` / `useUiPluginRecommendations` / `useCodingPlanBillingDiscountFromService` / `usePluginLoginRegion` 一致的模块导出期编译常量分派，并移除内层冗余条件，使禁用态完全跳过 `useBaseWorkspaceServices()` 订阅与 `useMemo(JSON.stringify(...))` 计算。
- **插件硬禁用去重与模块边界收口（`plugin-discovery`）**：将此前分散在 `apps/zcode-cli/packages/adapters/src/plugins/index.ts` 与 `live-inventory.ts` 的两份 `ZCODE_SITES_DISABLED` 判定收敛为 `discovery/index.ts` 导出的单一 `isDisabledPlugin(id, manifestName)`；既消除重复逻辑与 `live-config-watch` 对 `@zcode/shared` 的跨模块未声明依赖，又将 `plugins/index.ts` 行数压回 800 行上限以内以通过 CLI lint。
- **净第一方源码变动（`.ts/.tsx/.mjs/.mts`，`packages/` 与 `apps/`，排除 `test`/`tests`/`__tests__`/`fixtures`/`*.test.*`）**：
  - **Commit 2 定制适配**：35 个文件，+388 / -189 行（净 +199 行）。
  - **相对原 `dev`（`89c24337` → Commit 2 含合并）**：745 个文件，+35859 / -9983 行（净 +25876 行）。
  - **相对上游 `main`（`a4b44451` → 当前 `dev` 定制差量）**：736 个文件，+10851 / -14958 行（净 -4107 行）。
