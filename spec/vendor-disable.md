# 厂商能力硬禁用

## 产品规则

### v4.2.0 同步约束

- **Coding Plan Credits / 加油包硬禁用**：`CODING_PLAN_DISABLED = true` 下，服务层 `usageStatsService.getCodingPlanCredits`（及 `BigModelUsageQuotaProvider.getCodingPlanCredits` 纵深防御）直接返回中性空快照 `{ generatedAt: Date.now(), balance: null, purchase: null }`，不发起 `/api/biz/boosterPack/usage/remaining` 与 `/api/biz/boosterPack/products` 请求；Renderer 层 `useCodingPlanCredits`、`useV4SessionQuotaBanner` 通过模块导出期编译常量分派直接返回静态空态（零 hook、零 `clientConfigService.getSnapshot({ forceRefresh: true })`、零 `window.addEventListener("focus")`）；`SessionPane.tsx` 对无条件挂载的 `<ConversationQuotaBanner>` 增加 `!CODING_PLAN_DISABLED` 守卫。
- **新增遥测入口硬禁用（`ZCODE_TELEMETRY_ENABLED = false`）**：CLI `v4-bridge.ts#emitTurnFailureTelemetry` 与 Host `zcodeAgentService.ts` 的 `V4_NOTIFICATIONS.turnFailureTelemetry` 接收分支均在源头返回；UI `appTelemetry.ts` 的 `markOAuthLoginAttemptStarted` 与 `reportOAuthLoginResult`（`app_login_result`）在源头返回，不记录计时起点也不发送事件。
- **反馈模型上下文跟踪硬禁用（`ZCODE_VENDOR_ACTIONS_DISABLED = true`）**：`feedbackSubmitModelContext.ts#publishFeedbackSessionModel` 在源头返回；`SessionPane.tsx` 跳过反馈 provider label 派生并在两处上下文同步 `useEffect` 内源头返回，消除无消费者的模块级 Map 更新。
- **Subagents 模型选择器与迁移边界（`CODING_PLAN_DISABLED = true`）**：保留上游 `packages/shared/src/subagent-state-migration.ts` 的 `BUILT_IN_MODEL_DEFAULTS_REVISION = 1` 一次性迁移；`SubagentsSection.tsx` 对内置子代理隐藏 Coding Plan 专属「跟随主模型（follow-main）」选项及专属提示，回退为 2 态选择器（`Inherit default` + 具体模型）。
- **构建与打包期跳过 `zcode-update-signature.exe`（多处同名常量核对清单）**：在保留 `packages/desktop/src/main/autoUpdater.ts` `AUTO_UPDATE_HARD_DISABLED = true` 与 `packages/shared/src/env.ts` `ZCODE_AUTO_UPDATE_ENABLED = false` 全盘关闭自动更新（含 v4.2.0 `verifyWindowsUpdateInstaller`）的基础上，以下三处构建/打包脚本须保持与 `AUTO_UPDATE_HARD_DISABLED` 一致的跳过逻辑（`packages/desktop/package.json` 的 `prepare:windows-runtime-host` 不传 `--with-update-signature`；`packages/desktop/scripts/ensure-local-runtime-assets.mjs` 的 `AUTO_UPDATE_HARD_DISABLED = true`；`packages/desktop/electron-builder.config.js` 的 `AUTO_UPDATE_HARD_DISABLED = true`），跳过 `zcode-update-signature.exe` 编译、随包复制与签名校验；保留 `zcode-runtime-host.exe`、`zcode-installer-process-helper.exe` 及已有 updater 验签契约与 `update-signature.cpp` 源码。

### v4.0.0 同步约束

- 新增 `BUILTIN_PROVIDER_TEMPLATES_DISABLED = true`：添加模型供应商时隐藏全部 34 个内置模板，点击「添加供应商」直接创建自定义 `standard-personal` 供应商；`ProviderTemplatePicker.tsx` 源码保留供同步。底层继续只读随包静态 `config/provider/zcode-builtin.json`（`watch: false`），为自定义 API 模型校验与已保存旧模板配置提供必需的 `modelMatch: ".*"` 规则，但停止所有远端下载与 60s `#checkTimer` 定时器（`ProviderRuntime` 无 `accountSource` 时也不注册 `onDidCheckZCodeBuiltin`）。
- 扩大 `REMOTE_ROLLOUT_DISABLED = true` 范围：彻底关闭所有 `/api/v1/client/configs` 远端请求，覆盖 `clientConfigService.getSnapshot()`、`draftModelMigration`、内置供应商目录在线同步（`zcodeBuiltinEnvironment` / `zcodeBuiltinRemote`）、`usePluginStoreOrder` 与 `useUiPluginRecommendations`；`fetchZCodeBuiltinRemoteRelease` 与 `createClientConfigService` 在 `CODING_PLAN_DISABLED` 下不再读取旧 `zcodejwttoken`。
- `codingPlanSubscriptionService` 补齐 `getBillingDiscount`、`getManualClaimPlanPreviews`、`claimManualPlan`、`getRequestVerificationConfig`、`getForceUpdateConfig` 至禁用表，并在 `SessionPane` / `CodingPlanBillingDiscount` 与 `ModelProviderSection` 刷新按钮源头守卫。
- Help 与原生菜单统一收口为静默死按钮：补齐 `feedbackStore`（含「给产品提需求」及全仓 `openFeedbackSubmit`）与 `FeedbackHost` 不挂载、`OpenChangelog` 早退、`autoUpdater.checkForUpdateMenuClick` / `useDesktopUpdateMenu` 静默无 toast 无 IPC；`useVulnerabilityReportUrl` 在 `ZCODE_VENDOR_ACTIONS_DISABLED` 下直接返回空态并自然隐藏。
- v4.0.0 新增语音快捷键 `toggleVoiceInput`（`ShortcutSettingsSection` / `useVoiceInputShortcut`）归入 `CODING_PLAN_DISABLED`；`useOAuth.ts` 补齐 `activeProviderReadFailed: false` 并在 `PluginStorePage` 源头短路 `usePluginLoginRegion` 返回 `"none"`。
- CLI 新增实时插件热重载 `apps/zcode-cli/packages/adapters/src/plugins/live-inventory.ts` 必须在 `readEnabledPlugins` 按 `ZCODE_SITES_DISABLED` 过滤 `zcode-site`。
- v4.0.0 新增UI/CLI 埋点入口（`V4InteractionDialogs` 的 `permissionPromptShownClock`、`SessionPane` 的 `conversationRewindTelemetry`、`v4-bridge` 的 `turnAdmissionTelemetry` 与 `zcodeAgentService` 的 `plugin.discovery` 转发）均在源头按 `ZCODE_TELEMETRY_ENABLED` 守卫。
- 文档预装工具（`packages/desktop/src/preinstalled-tools/*`）按上游默认保留（`preinstalledToolsAutoInstall ?? true` + `utilityProcess` + `https://cdn-zcode.z.ai/zcode/preinstalled-tools`），作为新增工具二进制 CDN 例外；其余边界见 `spec/upstream-4.0.0-merge.md`。

### v3.18.2 同步约束

- 国内无关联登录新增的 Start Plan 材料、共享 JWT、家族 current 投影均归入 Coding Plan 永久禁用域。装配处不构造账号解析器或缓存；新材料读取及请求解析的直接调用也在读取旧 OAuth 凭据之前返回。保留原实现，不新增禁用版服务；自配模型与本地凭据能力不受影响。
- 本地系统凭据的数据根登记与 Linux 私有文件 fallback 不属于官方账号或 Data Sync；按 credential-security 合同保留。完整边界与人工验收见 `spec/upstream-3.18.2-merge.md`。

### v3.18.1 同步约束

- 官方 Composer 语音依赖 OAuth/JWT 与 ASR，属于 Coding Plan/厂商禁用域，不属于目录或自配端点例外。服务装配、renderer 代理、hook 入口与 start/ticket 边界同时关闭，不采集麦克风、不发音频或鉴权请求；原实现/协议/i18n 保留。
- 新 OAuth 账号可用性、关联资料刷新与失效回调不能读取旧账号或触发迁移。禁用时 Host 不装配 OAuth/反馈服务，不注册其刷新/失效回调；UI 登录 hook、官方 token 操作、账号家族迁移与 Highspeed owner 订阅在调用源头关闭，服务方法保留直接调用守卫。旧凭据原样保留，自配模型的凭据恢复不受影响。
- 营销资源 registry、营销 service 与专用 Cloud Content service 在装配处跳过，不创建作用域 UUID、缓存或本地 HTTP server；原实现和远端请求守卫保留。手动插件的媒体预览与 Gen UI 使用独立既有服务，保持可用。
- CLI 新增的 inspector allocation profiler、bundle hash 和样本记录受 MEMORY_DIAGNOSTICS_ENABLED 约束，关闭时不启动；保留 resident session 维护。Data Sync 的全局 Provider 不挂载业务 owner，新增本地会话控制不接入远程 Source 发现。
- 本地扩展按有效激活需求管理进程与探测，不属于远控或厂商域；规则和人工验收见 `spec/upstream-3.18.1-merge.md`。

### v3.17.2 同步约束

- 草稿 MCP 页面与设置页独立 `mcp-status` 探测复用本地插件能力，不能借新路由读取旧官方
  OAuth/JWT 或恢复 Coding Plan 鉴权。`CODING_PLAN_DISABLED` 时 Host 不构造官方身份头解析器、
  可信来源注册表与首次发放审计；反向鉴权请求直接返回既有 `official_auth_unavailable`。
  凭证解析函数自身也在读取凭据前返回，不创建并发解析缓存。
- 手动插件、自配 MCP 请求和本地草稿预热仍可用；Sites 的发现过滤、官方命令代理关断及
  遥测关断保持。运行时人工验收：旧登录配置下进入 MCP 设置/打开草稿插件页面，不能读取或
  发放官方身份头，也无官方鉴权与额度请求；自配 MCP 可按用户配置正常访问。
- 本地 HTML 预览、fork 与会话重启的同步范围及验收见 `spec/upstream-3.17.2-merge.md`。

### v3.17.1 同步约束

- 上游新增独立 Server 设备标识：`createServerHostServices` 与 `packages/server/src/stdioDeviceMid.ts`
  都会调用 `ensureTelemetryDeviceMid()` 生成/写入 `telemetry-state.json` 并注入 `X-Device-Mid`。
  `ZCODE_TELEMETRY_ENABLED = false` 时源头不调用、不生成、不写盘、不带头；实现函数与既有多调用点保留。
- 上游新增手机来源会话遥测（PC 代手机上报 `message_completion` / `agent_step`）：
  `RemoteConversationTelemetry` 通道与 `remoteConversationTelemetry` capability 保留，但 server
  capability 恒 `false`、Host 不订阅、Main 不派发；`zcodeAgentService` 不构造远端遥测 emitter。
- 上游新增 `ui_mode` 遥测维度与 `SyncTelemetryContext` 平台通道：遥测关闭时不构造 payload、
  不安装 preload 桥、不注册 Main handler、不订阅 store。
- 上游把渲染层本地 TTFT 改为默认开启并新增 CLI 侧 `local-ttft/recorder.ts`：遥测关闭时渲染层
  保持早退（不起 1 秒批次定时器与首字延迟采样），CLI 不安装采样。2026-11 起该链路更进一步：
  第一方 OTel 实现整体移除，渲染层 `local-ttft/initialize.ts` 固定为 no-op，OTLP exporter 与
  `OTLP_DIAGNOSTIC_EXPORT_DISABLED` 不再存在。见下文「2026-11 第一方 OTel 移除」。
- 上游新增官方内置插件 `zcode-site` 与 `official-command-endpoint` 本地代理：归入
  `ZCODE_SITES_DISABLED = true`。插件发现层按 `ZCODE_SITE_PLUGIN_ID` 与 manifest 名过滤
  official roots / cache / `installed_plugins.json` 所有来源，已安装或已启用记录不会恢复
  命令、MCP 声明或 UI surface；插件入口 `main()` 直接返回，不创建 HTTP API；不创建
  `official-command-endpoint`，不挂载 Sites 面板。插件包、命令与协议保留。
- 上游删除 `Remote{Mcp,Plugin,Skill}SyncDialog.tsx` 并改为 Data Sync 页面：接受删除，
  Data Sync 由 `spec/remote-disable.md` 的 `DATA_SYNC_DISABLED` 收口。

### v3.16.1 同步约束

- 上游新增插件生命周期遥测管道（Host → Main → TelemetryCore 的 `PluginTelemetry`、
  `plugin_lifecycle` / `plugin_usage` / `plugin_discovery` / `plugin_runtime_error` 事件）：
  事件类型与 schema 保留，但整条管道处于 `ZCODE_TELEMETRY_ENABLED = false` 之下——
  `telemetryCore.reportEvent` 早返回，Main 的 `desktopHostProcess.ts` 转发分支与 Host 的
  `reportPluginTelemetryEvent` 注入点同样有开关守卫，关闭时不构造跨进程载荷。
- 上游新增 `remoteDevices`（远程设备）设置页与 Source Server 更新通知订阅：归入远程域
  硬禁用，见 `spec/remote-disable.md` 与 `spec/upstream-3.16.1-merge.md`。
- 上游新增自动归档扫描器：按需运行（开启才启动定时器，间隔 1 小时），不做常驻空转，
  见 `spec/upstream-3.16.1-merge.md`。
- 上游新增引导「本机使用证据」读取（CLI 配置与会话库）：不接入，启动不读盘；
  `localUsageEvidence.ts` 代码保留但证据源不挂接。
- CLI 新增 off-peak runtime 模块保留源码，端口不注入，链路仍被既有工具策略与 host 拒绝
  路径挡住；不恢复、不读取、不派发旧任务。

### v3.15.1 同步约束

- 整体接收上游本地 UI Plugin、MCP Apps、Gen UI 与工作流增强，再按本规范收口新增厂商能力。
- 营销触达及营销资产归入 `ZCODE_VENDOR_ACTIONS_DISABLED`：不装配服务或资产 registry，不挂载营销 Provider，不启动轮询、online/visibility 监听或 MutationObserver，不请求营销内容及行为上报。
- Highspeed 加速卡归入 `CODING_PLAN_DISABLED`：不装配服务，不进入 prepareTurn 自动领卡、健康检查、权益恢复及 UI 调用。
- 历史 Highspeed metadata 不得重新打开分享入口；关闭该能力时，轨迹组件不注册加速卡 store 监听。官方端点路由在工厂入口返回，不创建配置读取器、HTTP adapter 或缓存；自配模型继续使用原始端点。
- 打包新增的 OTLP endpoint/headers 注入不能绕过 `ZCODE_TELEMETRY_ENABLED = false`；Host 与 CLI 均不构造 exporter、采样器或队列。已删除的 ARMS 专用模块不恢复。2026-11 起第一方 OTel 已整体移除，构建期 OTLP 注入与 Host/CLI exporter 不再存在。
- 打包 Desktop 固定提供动态工作流 `alwaysOn`；上游 `offeredMode` 表示开放状态，SettingService 持久化的 `userMode` 决定最终模式，允许用户选择 disabled/onDemand/alwaysOn。开发模式保持现有环境覆盖语义，远端灰度始终禁用。
- 保留上游测试源码，但安装、pre-push 与验证流程只执行静态检查，不隐式运行单测、E2E 或应用构建。

```text
Desktop 固定 offer(alwaysOn) → Host 配置 owner ← SettingService 用户模式
                                  ↓
                         会话 / CLI 生效模式 → UI 投影
```

验收：打包版无远端灰度请求时仍默认常开；切换模式并重新读取设置后结果一致。营销、Highspeed、遥测的新旧入口均不可生效且不持有后台资源；自配模型、普通 cron 与手动插件能力保持。保留已发布数据库迁移、校验与旧闲时任务行，不执行业务修复或恢复。

本构建只支持**自带 API Key 接入**：用户自行配置供应商与模型端点，应用不再提供 ZCode 官方套餐
（Z.ai / BigModel Coding Plan）的任何能力，也不再主动请求厂商账号、套餐、额度、支付、社区、
反馈工单与厂商外链。

这条规则由 `packages/shared/src/env.ts` 里的常量表达。它们都是**编译期硬编码**的布尔常量，
不读取运行时环境变量，因此部署环境注入端点也无法重新启用：

| 常量                                  | 值      | 负责的范围                                                                   |
| ------------------------------------- | ------- | ---------------------------------------------------------------------------- |
| `ZCODE_VENDOR_ACTIONS_DISABLED`       | `true`  | 社区、反馈工单与附件、分享、产品文档、更新日志与漏洞外链                     |
| `CODING_PLAN_DISABLED`                | `true`  | 套餐域：界面、服务边界、启动账号恢复                                         |
| `REMOTE_ROLLOUT_DISABLED`             | `true`  | 远端灰度及 `/api/v1/client/configs`（含内置供应商、草稿迁移、商店排序/推荐） |
| `MARKETPLACE_AUTO_REFRESH_DISABLED`   | `true`  | 官方商店进入页面时的目录自动刷新                                             |
| `BUILTIN_PROVIDER_TEMPLATES_DISABLED` | `true`  | 添加模型供应商界面隐藏全部内置模板，仅留自定义 API 接入                      |
| `ZCODE_TELEMETRY_ENABLED`             | `false` | 数仓事件、ARMS RUM 出网、设备标识与本地 TTFT 采样                            |
| `MEMORY_DIAGNOSTICS_ENABLED`          | `false` | 内存诊断采样定时器                                                           |
| `ZCODE_SITES_DISABLED`                | `true`  | 官方内置站点插件 `zcode-site` 与 official-command 代理                       |

远程 workspace、手机远控与消息平台 Bot 的硬禁用由 `spec/remote-disable.md` 单独约束，
与上表是相互独立的轴。

注意：`REMOTE_ROLLOUT_DISABLED` 关闭的是**远端灰度拉取通道**，不等于「灰度覆盖的功能全部
关闭」。动态工作流本体的启用状态已改为按构建档位硬编码（见文末「变动历史」），不再是
本地默认值 `disabled`。

Desktop Main 不加载或等待 ARMS 初始化，也不在窗口聚焦、OAuth 回调或启动后更新 ARMS 用户身份。关闭遥测时不允许以诊断名义创建 ARMS SDK、周期采样或远端上报。崩溃本地记录属于稳定性日志，仍保留。

Host 服务装配不创建没有注册或消费方的 commands、hooks、memory 服务对象；这些工厂与公开入口仍保留，真实请求路径按需调用。

### 明确保留的厂商读取（目录例外）

以下读取会请求外部 CDN 端点，但**有意保留**，因为它们提供的是内容目录或本地文档运行时工具而非账号事实：

- 插件市场目录与插件下载（CDN）。
- 文档预装工具随启随下（`https://cdn-zcode.z.ai/zcode/preinstalled-tools`，由 `packages/desktop/src/preinstalled-tools/*` 拉取并校验 SHA-256 落盘 Python/qpdf/Pandoc/Poppler/LibreOffice，无官方账号或设备标识头）。
- 用户自行配置的模型端点请求（自带 API Key 的正常业务流量）。

内置供应商配置不再在线同步 `/api/v1/client/configs`（`builtin_provider_config_json`），改为只读加载随包本地静态 `config/provider/zcode-builtin.json`；「插件市场目录」例外仍只覆盖 ZCode 官方市场 `zcode-plugins-official`。
`claude-plugins-official` 是普通个人来源，**不得列入默认市场源、必须可删除、不得自动
补种**；用户可从任意来源手动添加，行为与其他第三方市场一致，不再保留官方 id、
专用展示/置顶、图标增强、30 秒超时或刷新失败静默。约束与上游同步复核方式见
[默认市场源硬约束](../docs/claude-code-marketplace-plugin-compat.md#默认市场源硬约束)。
它不属于「保留必须存在」的厂商读取，用户移除后不得借由任何补种或恢复路径重新出现。

远程工作区运行资产下载（`cdn-zcode.z.ai`）**不再是例外**：远程 workspace 已在
`spec/remote-disable.md` 中整体硬禁用，该下载路径不再触发。

## 三层边界

禁用一个产品域必须同时在**三层**收口。只做界面隐藏会留下后台请求（历史问题即出于此），
只做服务边界会留下无效入口与误导性界面。

```text
1. 入口层   quick pick / 菜单 / 帮助弹窗 / IPC / 桌面命令
                 │  能力探测与命令执行都在这里直接短路，不发请求
                 ▼
2. 服务边界 usageStatsService / codingPlanSubscriptionService / offPeak / clientScenes
                 │  读取返回空值，动作返回中性值，不请求厂商，不写 warn/error 噪声
                 ▼
3. 启动恢复 OAuth 缓存会话、套餐权益与额度查询、账号来源解析
                 │  不读缓存账号、不认 OAuth 凭据、不查权益与定价
                 ▼
```

### 1. 入口层

- 桌面 `PlatformChannels.CanOpenCommunity` 直接返回 `false`；不得调用 `resolveCommunityUrl`，
  因而不得读取远端 help 配置。
- 桌面 `DesktopCommandIds.OpenFeedback` 入口即短路：不读远端配置，也不发送
  `PlatformChannels.OpenFeedbackDialog`（站内表单已无法提交，打开它只会误导）。
- 桌面 `resolveCommunityUrl` / `resolveFeedbackUrl` 自身也短路，避免任何新增调用方绕过入口守卫。
- Web 的 `canOpenCommunity` / `openCommunity` / `openFeedback` 与桌面同构。
- 入口**保留可见**（社区项除外，它由能力探测恒 `false` 自然不显示），点击后无反应；
  与 `helpMenuActions.ts` 既有写法一致。

### 2. 服务边界

`CODING_PLAN_DISABLED` 为真时：

- `usageStatsService` 的权益与额度读取返回**不可用空快照/空值**，不返回旧账户的缓存事实，
  使调用方无需 `try/catch` 即可安全降级。
- `codingPlanSubscriptionService` 的套餐、定价、支付、订单、协议方法返回空值/空列表，
  且**不写**失败日志——界面已隐藏，报错只会污染日志。
- 动作类方法的返回类型是具体接口（如 `CodingPlanAgreementResponse`），必须返回类型合法的
  中性值（空字符串/零值），不得抛出，也不得让调用方把空值误判为成功。
- 闲时任务整个域禁用：不再读取远端灰度配置（返回本地 disabled），入口不渲染，服务拒绝。
- `clientScenesService.list()` 返回空列表且**不写 warn 日志**；建议提示词与自动化模板为空，
  手动创建入口保留。

### 3. 启动恢复

- 启动时跳过**整个** OAuth 缓存会话恢复流程：不读缓存 `user_info`、不做账号刷新、
  不写 `welcomeScreenOpenReason`。
- **必须显式** `setIsRestoringOAuthSession(false)`。该标志的唯一写者就是这条恢复流程，
  漏写会让 `shouldBlockRootRender` 恒为真，启动画面永久挂住、工作区会话永不恢复。
- 账号来源解析不再信任本地 OAuth 凭据：不为 `oauth:active_provider` /
  `oauth:{zai,bigmodel}:access_token` 发起 `getCustomerInfo`、组织 `api_keys` 或套餐权益查询。
- 不删除凭据文件（删除不可逆）；旧凭据只是不再被读取。
- `providerSettingsService.refresh()` 仍照常执行（目录同步属保留例外）。

### 模型请求层

官方 Coding Plan 网关改写停用：指向 `open.bigmodel.cn` / `api.z.ai` 的 anthropic 端点
**直连用户配置的地址**，不再改写到 `zcode.z.ai/api/v1/ultra*`。否则自带 API Key 的请求
与凭证会流经厂商网关，与「只支持自带 API 接入」直接冲突。

## 状态所有者

| 状态                     | 唯一所有者                                                        |
| ------------------------ | ----------------------------------------------------------------- |
| 是否提供套餐（产品开关） | `packages/shared/src/env.ts` 的编译期常量                         |
| OAuth 登录态与恢复中标志 | `packages/ui/src/store/index.ts`，仅由 `useRootOAuthEffects` 写入 |
| 权益与额度事实           | `usageStatsService`（宿主侧），renderer 只经 it 读取              |
| 套餐商品与订单事实       | `codingPlanSubscriptionService`（宿主侧）                         |
| 闲时任务准入             | host `zcodeAgentService`（`offpeak_disabled`）                    |

## 闲时任务运行链路硬禁用

`CODING_PLAN_DISABLED = true` 时，闲时任务在 Host、Desktop Main、共用 scheduler 和 Agent CLI
均无运行入口。Host 不装配 `IOffPeakTaskService`、Repo、远端 client 或同步定时器；scheduler
不创建闲时任务 Repo 与在途/退避状态，不恢复、认领、计数、派发或以旧任务决定进程存活。
Main 不因闲时任务唤醒 scheduler，也不把闲时任务派发给 Host；Host 拒绝迟到或伪造的
`OffPeakRun`。CLI 不接受启用闲时工具的旧策略或会话参数，不注入 OffPeakPort。
Main 与 scheduler 的消息类型由 shared 统一声明，历史协议导入路径不再需要保留兼容。
`offpeak/create` 返回现有 `offpeak_disabled` 结果，`offpeak/list` 返回空列表；未注册的
直接服务 RPC 可以报告不可用，不得因此启动闲时任务资源。

```text
旧 off_peak_tasks 行 ── 保留原值；不恢复、不轮询、不派发、不结算
普通 cron 写入 ── Host 唤醒 Main ── 共用 scheduler 认领与派发 ── 无工作后自退
闲时任务入口 ── Host/CLI 硬禁用 ── 无 Repo、同步 timer、额外进程或远端请求
```

旧版数据库必须能直接升级：保留 `off_peak_tasks` 表、列、索引、历史迁移及其校验内容。
共享 tasks-index 迁移仍执行，但禁用时跳过会改写旧闲时任务状态行的 Repo 初始化修复；
旧行保持原值且不被读取或改写。这不是为将来恢复留路，而是数据库迁移完整性的要求：
表、列、索引与已发布迁移必须保持可升级，业务初始化修复不得改写这些历史行。
普通 cron 自动化与共享数据库准备流程保持可用。

遥测与内存诊断均硬关闭时，Agent CLI 保留 resident session 收敛和事件存储淘汰的
60 秒维护节拍，但不构造资源采样器、不读取 CPU/RSS/heap 或生成采样标识。

静态验收：无任务时 scheduler 沿现有机制自退；只有 cron 任务时正常派发；只有旧闲时
任务行时不延长 scheduler 存活、不改写旧行、不触发 Host 同步或 Agent 工具。
上述场景只记录为人工验收清单，不在本项目修改流程中运行应用、单测或 E2E。

## 验收场景

静态可验证：

1. `CanOpenCommunity` 的处理器体内不出现 `resolveCommunityUrl` 调用。
2. `openFeedback` 在读取远端配置之前返回。
3. `useRootOAuthEffects` 的早退分支显式调用 `setIsRestoringOAuthSession(false)`。
4. `usageStatsService` 与 `codingPlanSubscriptionService` 的每个方法在 `CODING_PLAN_DISABLED`
   为真时都有短路返回，且不出现 `throw` 与失败日志。
5. `providerSettingsService.refresh()` 路径仍会调用内置目录同步。
6. 空任务列表在重新验证时不回退到 loading 占位符，且前后都为空的列表复用同一数组引用。
7. 不带 `taskMeta`/`taskId` 的 bulk `workspace_task_list_changed` 事件按工作区去重。

运行时（人工）验证：

- 冷启动应用，网络面板中不出现 help/community 的 `/api/v1/client/configs` 读取，
  也不出现 `/api/biz/*`（账号、套餐、定价、支付、订单）与
  `/api/v1/coding-plan/reset/*`、`/api/v1/mcp/usage` 调用。
- 旧版本登录过的配置启动后侧边栏显示未登录，且不出现登录门禁永久 loading。
- 无任务工作区停留观察，侧边栏「任务」区不闪烁。

## 禁用是永久的

上表的豁免能力**永不恢复**。这些常量表达的是本构建的永久产品边界，不是临时开关：
后续改动不需要为「将来打开」预留入口、参数、分支或迁移路径，也不要写「恢复时改回」之类的
说明。唯一例外是 `MEMORY_DIAGNOSTICS_ENABLED`——它不是产品能力开关，而是排查内存增长时的
本地取证开关，默认保持 `false`，需要取证时才临时置 `true`。

另一类例外是 **2026-11 第一方 OTel 移除**（`spec/dependency-upgrade-2026-11.md` T5）：
桌面与 CLI 的第一方 `@opentelemetry` 声明、SDK、exporter 及运行时实现已删除，
`@zcode/telemetry` 与 UI 的 user action wrapper 只保留 no-op 接口。`ai@7` 已移除 AI SDK 的
`@opentelemetry/api` 依赖，当前生产依赖图中的 `@opentelemetry/api` 传递例外来自
`@modelcontextprotocol/{client,server}@2.6.0` 和模型列表用的 `@anthropic-ai/sdk@1.25.0`。
Anthropic 客户端仅在用户点击获取时创建，显式固定 `openTelemetry: false`，禁止创建追踪、注入追踪头或另发遥测请求。
不得重新引入第一方 OTel 声明、SDK、exporter、队列、
定时导出或构建期 OTLP 注入。这些被删除的 OTel 文件是对「保留禁用实现」规则的**显式例外**，
删除理由与清单见 `spec/dependency-upgrade-2026-11.md`，不是重新清理其他禁用实现的先例。

### 为什么保留实现而不是删掉

被禁用能力的实现代码、组件、协议与 i18n 文案**保留**。理由不是留待恢复，而是**降低同步上游的
成本**：上游仍在持续改动这些文件，一旦删除，上游对它们的每次改动都会变成 modify/delete 冲突，
逐轮合并都要人工裁决；保留一份被守卫包住的实现，上游改动原逻辑时能自然合并。

由此产生三条修改约束：

1. **不要删除被禁用能力的实现文件。** 认为「反正不用」而清理掉，是下一轮合并冲突的来源。
   已删除的文件仅限以下四类，其余一律保留：ARMS 启动与专用共享源文件
   （`appARMSBootstrap.ts`、`armsEventRedaction.ts`、`armsUserIdentity.ts`、
   `armsRumShared.*`——ARMS 属另一条产品线，按要求整体删除，含其编译产物）、
   `useOffPeakTaskNotifications.ts`（闲时任务通知 hook）、2026-11 OTel 移除清单
   （`localTtft*`、`rendererActionTrace*`、`rendererActionTrace.ts`、CLI
   `otlp-exporter.ts` / `agent-metrics.ts` / `agent-trace-support.ts` 等，详见
   `spec/dependency-upgrade-2026-11.md`），以及仓库无关的
   `.vscode/*` 与 `third-party/upstream/*.txt`。
2. **守卫写成「常量 + 原逻辑并列」，不要为了简洁重排原逻辑结构。** 守卫只是新增分支，
   原逻辑保持原本的写法与顺序，上游 diff 才能落在原逻辑上并被干净合并。
3. **不要新增第二套实现或兜底路径。** 禁用时直接在守卫处返回；不要再写一套「禁用版逻辑」，
   既会与上游漂移，也违反「一个所有者、一条路径」。

### 功能与资源：两个都必须「完全禁用」

禁用必须同时满足两个维度，缺一不可：

| 维度             | 要求                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| **功能完全禁用** | 无任何可用入口与生效路径：界面触发、IPC/命令、服务装配、启动恢复四类入口全部在源头短路。       |
| **资源零占用**   | 不新增进程/线程/协程，不留定时器、轮询、重连、订阅与常驻缓存，不忙等、不空转，也不让别处空转。 |

**从源头禁用，而不是在半路拦截。** 优先级从高到低：

1. **不构造**：服务装配、对象构造处直接跳过。这是最彻底的一层——不构造就不会挂监听、
   不会分配内部集合、不会起预热。典型：`createLocalServices` 不注册 `IBotsService`，
   同时不构造其远端桥接（该桥接构造即 `parentPort.on("message")`）。
2. **不注册**：无法避免构造时，至少不注册常驻监听/订阅（`setInterval`、`on("message")`、
   广播订阅、IPC 事件订阅）。判据是「事件的发送方是否也随之禁用」——发送方不存在时，
   订阅就是纯空跑，应在注册处跳过。
3. **不进入**：UI 触发、IPC handler、命令入口、启动恢复在**源头**返回。
   打开一个会探测环境的弹窗、进入一个会建连的向导，都算进入——弹窗挂载本身就可能
   spawn 子进程或发请求，必须在打开它的动作处拦住，而不是在弹窗内部逐项判断。
4. **半路拦截（仅作纵深防御）**：在已进入的路径上逐层返回。这层可以保留以免遗漏调用方，
   但**不能只做这一层**——它意味着资源已经付出（进程已 spawn、定时器已起、请求已发）。

**空转与忙等**：禁用后不允许任何周期性或条件性空跑。具体判据——
没有消费者的事件订阅、永不触发的重连与轮询、靠超时兜底的探测、为已禁用能力保留的
定时器/采样器/健康检查，都属于空转，必须在源头关掉。scheduler 的「无待触发工作时自退、
需要时唤醒」是既有正确机制，不属于空转，保持不动。

**不要用超时兜底禁用**：禁用判定必须是编译期常量，不能写成「等一会儿没响应就当禁用」。
超时会把禁用变成延迟 + 噪声（例如调用未注册的 RPC channel 会等满 `ChannelServer` 超时
才 reject，并在 Host 留下 `Unknown channel` 日志），既不是完全禁用，也白白占用时间。

## 已知的间接守卫（复核要点）

以下出口**没有**自己的常量判断，只依赖调用方在 `ZCODE_TELEMETRY_ENABLED` 关断时不装配
上报 context。当前不可出网，但新增调用方即可绕过，属复核时要盯住的薄弱点：

- `packages/desktop/src/main/desktopResourceTelemetry.ts` 的 `reportResourceCustom`
  与 `ingestToolExecResource`：只判断 `globalContext`，而该变量唯一写点是
  `configureDesktopResourceTelemetry`，只在 `main/index.ts` 的
  `if (ZCODE_TELEMETRY_ENABLED && ZCODE_ARMS_RUM_ENDPOINT)` 内调用。
- `packages/desktop/src/main/desktopNetworkTelemetry.ts` 的 `reportNetworkCustom`
  与 `ingestHostNetworkObservations`：同构，context 由
  `configureDesktopNetworkTelemetry` 在同一守卫内装配。

给这两处新增调用方前，必须确认它不在关断路径上；不要用「反正不会出网」代替判断。

`packages/desktop/src/preload/index.ts` 不安装 ARMS bridge 转发或调度补丁。v3.15.1 新增的
ARMS browser bootstrap/init 与已删除启动模块相同，均不纳入本构建；仅针对这些模块的
测试一并移除。保留的 bridge 实现以遥测常量守卫，不注册监听或定时器。CLI 的 MCP
遥测 tracker 也不构造，避免为无消费者的事件维护统计缓存。

## 上游同步复核清单

每次把上游并入本分支后，除 `AGENTS.md` 的通用要求外，按此清单核对本 spec：

1. `git diff <merge-base> <merged> -G'ZCODE_TELEMETRY|ARMS|RUM|telemetry'` 为空，
   或新增命中项全部位于守卫内。
2. 上表六个常量值未被回退，且 `spec/remote-disable.md` 的三个常量同样未被回退。
3. 新代码没有为已禁用能力新增常驻子进程、定时器、长轮询、重连或采样器。
4. `off_peak_tasks` 的表/列/索引/已发布迁移与校验值保持字节不变。
5. 新增遥测事件类型（如 v3.16.1 的插件生命周期事件）只允许落在守卫后的管道里；
   检查每个新事件的 Host/Main 转发分支都有开关守卫，不允许「无守卫转发 + 仅核心兜底」。
6. `DEFAULT_PLUGIN_MARKETPLACES` 未被回退为包含 `claude-plugins-official`；
   `isOfficialMarketplaceId` 只认 `zcode-plugins-official`，claude 可被用户从任意来源手动
   添加；市场源管理中 claude 的移除入口仍在；`ensureDefaultPluginMarketplaces` 未新增对
   缺失 claude 记录的补种，也未恢复 30 秒专属超时、刷新失败静默、图标增强或专用置顶。
   执行
   `git diff <merge-base> <merged> -- packages/shared/src/plugin-marketplaces.ts apps/zcode-cli/packages/contracts/src/plugins/index.ts packages/ui/src/settings/PluginStoreSourcesDialog.tsx`，
   命中项只能是既有保留实现，不能把 claude 加回默认列表或官方保留 id。

## 变动历史

### 2026-11 第一方 OTel 移除（显式例外）

- **决策**：移除桌面与 CLI 的全部第一方 `@opentelemetry` 声明与运行时实现；`@zcode/telemetry`
  与 UI `runUserAction/startUserAction` 保留包名/接口，改为 no-op。`ai@7` 已移除 AI SDK 的
  `@opentelemetry/api` 依赖；当前生产传递例外来自 `@modelcontextprotocol/{client,server}@2.6.0` 和关闭追踪的 `@anthropic-ai/sdk@1.25.0`，
  desktop `react-scan` 的 dev-only 链继续作为 dev 残余保留。
- **依据**：`spec/dependency-upgrade-2026-11.md` T5。此前 OTel 导出被
  `OTLP_DIAGNOSTIC_EXPORT_DISABLED` / `ZCODE_TELEMETRY_ENABLED` 守卫；守卫下的实现仍会占用
  构建依赖与打包闭包，因此本轮按用户要求整体删除，而不是继续保留第二套禁用实现。
- **不变的部分**：`ZCODE_TELEMETRY_ENABLED = false`、ARMS 现状、手机远控/远程 workspace/
  Data Sync/Sites/Bots 等既有硬禁用域不变；`packages/shared/src/local-ttft/contract.ts`
  协议契约、`flushLocalTtftLogs()` 与 CLI device-MID 的其他生产者/消费者保留。
- **验收（静态）**：源码与 manifest 中第一方 `@opentelemetry` 命中为 0；no-op 路径不创建
  定时器、队列、轮询或网络调用；不启动应用、不运行 E2E/制品构建。

### 2026-10-21 动态工作流不再读服务端与环境变量，缺省「通过命令启用」

- **决策**：动态工作流的档位只有两个来源——**用户设置**与**缺省值**。不读远端灰度、不读
  环境变量。缺省为 `onDemand`（「通过命令启用」）：`/workflow` 命令与技能入口可见，十个
  工作流工具等首次 `/workflow`、Resume 或 Configure 后才注册给模型。用户可在设置里改成
  `disabled` 或 `alwaysOn`。
- **依据**：`REMOTE_ROLLOUT_DISABLED = true` 已永久关闭远端灰度拉取；环境变量是开发期
  临时手段，留在产品链路里只会让「看起来可配置」与「实际不生效」并存。上游 v3.16.2 把
  灰度语义改为「用户选择永远生效」，本决策在此基础上把「提供」一侧彻底收敛到本地缺省。
- **涉及文件**：`packages/shared/src/dynamic-workflow-feature.ts`（删除
  `ZCODE_DYNAMIC_WORKFLOW_MODE_ENV`、`DEFAULT_DYNAMIC_WORKFLOW_MODE` 改为 `onDemand`、
  `resolveDynamicWorkflowClientConfig` 去掉 `env`）、
  `packages/services/src/coding-plan-subscription/bigmodelCodingPlanSubscriptionProvider.ts`
  （删除 env 短路分支）、`packages/desktop/src/main/desktopRuntimeEnv.ts`（删除
  `resolveDynamicWorkflowModeHostEnv` 与注入）、`packages/server/src/remote/connect.ts`
  （移除远端透传键）、`packages/shared/src/env.ts`（注释同步）。
- **不变的部分**：`REMOTE_ROLLOUT_DISABLED` 仍为 `true`；`DynamicWorkflowClientConfigSource`
  的 `remote` / `override` 取值保留为类型域，但本仓库不再产生 `override`；
  `resolveDynamicWorkflowClientConfig` 仍接受 `remote` 入参（不可达，保留原逻辑结构以降低
  同步成本）；独立 CLI（`apps/zcode-cli`）的 `--workflow-mode` 缺省仍为 `disabled`。
- **验收场景（人工；本流程只做静态检查，不运行应用）**：
  1. 冷启动进入设置「常规」，交互行为卡片内的工作流设置行出现，「默认」标签落在「通过命令启用」上；
  2. 会话输入 `/` 的命令目录包含 `/workflow`；首次 `/workflow` 后模型才拿到十个工作流工具；
  3. 系统层预设 `ZCODE_DYNAMIC_WORKFLOW_MODE=alwaysOn` 后冷启动，默认档位仍是「通过命令启用」。
- **反路径**：`git grep ZCODE_DYNAMIC_WORKFLOW_MODE -- packages apps ':!*test*'` 只允许命中
  `desktopRuntimeEnv.ts` 的 `delete inheritedEnv[...]` 一行（继承层拦截，不是读取）；出现任何
  读取点即为回退。测试里的负向断言与 docs 的历史注记允许存在。上游若重新引入该键的读取，
  需在合并时重新收口。用户把设置改成 `disabled` 后 `/workflow` 与工作流 tab 一并消失，改回
  `onDemand` 立即恢复。

### 2026-10-04 动态工作流在桌面打包档硬编码开启（已被 2026-10-21 取代）

- **取代说明**：2026-10-21 起 main 注入层整体删除，`ZCODE_DYNAMIC_WORKFLOW_MODE` 在本仓库
  不再存在；缺省档位改为 `onDemand`。以下内容仅作历史记录，其中的环境变量与打包档分支已不存在。
- **决策**：动态工作流（dynamic workflow）不再是「灰度默认关闭」的功能。Desktop main 在
  fork Host 前对 `ZCODE_DYNAMIC_WORKFLOW_MODE` 的档位决策改为：未打包 dev 透传合法值
  （不变）；**打包 preview 与 production 一律固定写入 `alwaysOn`**，忽略 shell 与用户系统
  环境变量——本机环境变量既打不开也关不掉该功能。
- **依据**：`REMOTE_ROLLOUT_DISABLED = true` 已永久关闭远端灰度拉取，桌面 production 档
  原本永远落在 fail-closed 的 `disabled`，正式版用户无法使用该功能。本次把它从「灰度关闭」
  改为「产品常开」，只改 main 注入层的档位决策（`desktopRuntimeEnv.ts` 的
  `resolveDynamicWorkflowModeHostEnv`）；Host 快照、会话门、CLI 工具注册与 UI 可用性快照
  整条链路沿用既有实现，不新增兜底或第二套开关。
- **不变的部分**：`REMOTE_ROLLOUT_DISABLED` 仍为 `true`，远端灰度通道不出网；Web/server
  Host 没有 main 注入层，仍由自身进程环境变量决定（未配置即 disabled）；shared 的
  `DEFAULT_DYNAMIC_WORKFLOW_MODE` 仍为 `disabled`（dev 未覆盖与 server 未配置时的缺省）；
  cron scheduler 派生的会话与 Host fork 走同一 `buildHostProcessEnv`，随打包档一并常开。
- **涉及文件**：`packages/desktop/src/main/desktopRuntimeEnv.ts`（档位决策与注释）、
  `packages/shared/src/dynamic-workflow-feature.ts` 与 `packages/shared/src/env.ts`（注释同步）。
- **验收场景（人工；本流程只做静态检查，不运行应用）**：打包 production 产物冷启动后——
  1. 设置「自动化」页出现「工作流」tab，saved workflows 列表可查看与管理；
  2. 会话输入 `/` 的命令目录包含 `/workflow`，回车后展开 dynamic-workflows 技能；
  3. 让模型创建一个多阶段工作流，CreateWorkflow 工具卡出现，run 时间线与产物区正常渲染；
  4. 在系统层预设 `ZCODE_DYNAMIC_WORKFLOW_MODE=disabled` 后冷启动，功能仍然可用
     （main 先删除继承值、再固定写 `alwaysOn`）。
- **反路径**：dev（未打包）不设置该环境变量时功能默认关闭；server 部署未配置环境变量时
  默认关闭——两处都维持 fail-closed 缺省，不随本次改动改变。

## 桌面分享派生资源约束（2026-10-25）

会话分享永久禁用时，SessionPane 使用现有编译期常量在源头停止分享历史轮次、预览、选择集合与指纹派生，不注册分享选择 store 订阅，不挂载分享浮层/选择面板，不触发预检缓存重置与 RPC。原实现与顺序保留；正常 Timeline、导入会话内容的展示不受影响。

人工验收：打开长对话持续输出、切换任务和语言，正常内容与滚动保持原行为；分享派生函数不执行，无分享订阅、预检或浮层挂载。只执行静态检查，不自动运行应用或测试。

## 2026-10-25：Highspeed 与闲时任务全链路零工作

- Highspeed 全量禁用且不展示：包括旧历史 metadata 的 Fast/加速标识、紫色渐变/粒子/扩散、耗时加速样式、页脚、分享通知、模型菜单特殊样式、倒计时。持久化数据及协议保留，但不得为它扫描历史、聚合统计、注册监听、启动时钟/动画、恢复缓存或改写模型执行。此规则覆盖旧文档中保留历史 Highspeed 展示的约定。用户自配模型仍可使用，名字匹配 highspeed 不能启动厂商特效。
- 闲时任务不进入资格查询、列表/历史/编辑/创建、按钮、工具完成卡派生、重试/暂停/继续/删除 RPC，不订阅专用 store 或轮询。旧任务正文作为普通历史保留；不读取、修复或迁移旧闲时业务行。普通 cron 自动化和动态工作流保持现有行为。
- 合并与修改须沿 UI 入口 → hook/store → Host/Main/scheduler → CLI 工具/运行时检查；仅在服务内部 return 不足以阻止客户端等待和空转。新调用方、旧历史恢复、名称驱动样式和默认挂载必须同时受现有编译期常量约束，不能新增运行时开关或超时兜底。

人工验收：普通及旧 Highspeed 历史不出现任何加速展示或时钟；输入/模型切换正常；无 Highspeed 请求、通知恢复、统计或动画。旧闲时工具记录不生成专用卡片，自动化仅保留普通 cron/工作流；无闲时 RPC/轮询，旧库数据与迁移不变。实施只执行静态检查。

静态消融与合并核对：保留组件入口、派生入口和 RPC/store 写入口的守卫，各自阻止挂载副作用、历史扫描与潜在独立调用，不能只保留末端服务守卫。Highspeed 专用 Map/Set 在禁用时不构造；普通历史与模型选择继续走原路径。`ConversationTimeline` 使用的
`createConversationTurnRenderUnitsSelector` 与 `buildConversationTurnRenderUnits` 两个入口都必须在
footer 索引与 `markHighspeedOutputFooterUnits` 之前早退，不能只守其中一个入口。闲时存储准备不构造 OffPeakTaskRepo，共用 schema/已发布迁移仍由普通 Repo 执行；Main 的闲时唤醒与 active-count/result 入口也必须短路，不能唤醒共用 cron scheduler。

提交治理（2026-10-25）：本轮对既有上游 Bot/Highspeed 文件只增加编译期禁用守卫，不改变状态所有者或新增运行服务。沿用 architecture-policy.yaml 的存量文件精确路径例外，仅豁免列出的 9 个文件的 unmanaged-new-file 规则，不修改上游快照、baseline 或全局门禁。例外不允许新增文件、恢复能力或扩展职责；后续职责与边界变化须单独完成受管模块设计。
