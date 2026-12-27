## 核心原则

- 新增或修改行为前，先更新对应 spec；目录不存在时按需创建。先明确产品规则、状态所有者、接口和验收场景，再实现代码。
- 以当前检出的源码、`package.json` 和架构策略为准。说明中只保留当前仓库提供的功能、命令和文件；删除功能时同步清理指令和技能中的引用。
- 定位问题时，未明确要求修改代码就先调查原因。结合源码、日志和运行时证据，区分已确认原因与待验证假设。
- 保留与任务无关的本地改动，不自行恢复已移除的模块或内部依赖。

## 项目背景与硬禁用边界

- 本项目基于开源项目改造。厂商能力通过编译期硬编码关闭，保留原有实现以便追踪和维护；ARMS 启动模块及其专用代码已按用户要求移除。不得仅隐藏 UI、改用运行时环境变量或远端配置重新启用这些能力。具体产品规则和目录例外见 `spec/vendor-disable.md`。
- **禁用是永久的**：被禁用的能力不会恢复。不要为「将来打开」预留入口、参数、分支、迁移或恢复说明，也不要写「恢复时改回」之类的注释。
- **不要删除被禁用能力的实现文件、组件、协议或 i18n 文案。** 保留它们不是为了恢复，而是为了降低同步上游的成本：上游仍在改这些文件，删除会让每次合并都产生 modify/delete 冲突。守卫写成「常量 + 原逻辑并列」，原逻辑保持原本结构与顺序，也不要为此新增第二套「禁用版实现」。
- **禁用必须同时做到「功能完全禁用」和「资源零占用」**：不留可用入口与生效路径，也不新增进程/线程/协程、定时器、轮询、重连、订阅或常驻缓存，不忙等、不空转，也不让别处空转。
- **从源头禁用，不要在半路拦截**：优先级依次是「不构造」（服务装配/对象构造处跳过，如 `IBotsService` 及其远端桥接）→「不注册」（常驻监听、`setInterval`、广播/IPC 事件订阅）→「不进入」（UI 触发、IPC handler、命令、启动恢复在源头 return，打开弹窗/向导也算进入）→「半路拦截」仅作纵深防御，不能只做这一层。禁用判定必须用编译期常量，不得用超时兜底。完整判据见 `spec/vendor-disable.md` 的「功能与资源」一节。
- 必须保持 `packages/shared/src/env.ts` 中的 `ZCODE_TELEMETRY_ENABLED = false`：不向厂商发送数仓事件、ARMS RUM 等远程遥测，也不启动无用途的上报队列和采样器。`MEMORY_DIAGNOSTICS_ENABLED = false` 保持内存诊断定时采样关闭。
- 第一方 `@opentelemetry` 声明与运行时实现已按 `spec/dependency-upgrade-2026-11.md` T5 移除；`@zcode/telemetry` 与 UI user action wrapper 只保留 no-op 接口，不创建定时器、队列、轮询或网络调用。`ai@7` 已移除 AI SDK 的 `@opentelemetry/api` 依赖；当前生产依赖图中的 `@opentelemetry/api` 传递例外来自 `@modelcontextprotocol/{client,server}@2.6.0` 和仅按需获取模型列表的 `@anthropic-ai/sdk@1.25.0`（必须显式 `openTelemetry: false`）。不得重新引入第一方 OTel 声明、SDK、exporter、构建期 OTLP 注入或新的上报入口。
- Desktop Main 不得启动 ARMS SDK 或更新 ARMS 用户身份；本地崩溃记录可以保留，但不得因此恢复远端遥测或采样。
- 必须保持 `CODING_PLAN_DISABLED = true`：官方 Coding Plan 的登录 OAuth、缓存会话恢复、权益与额度、套餐/支付查询及官方模型网关改写均不可恢复出网。入口、服务边界和启动恢复三层守卫应保持一致。
- 保持现有 `REMOTE_ROLLOUT_DISABLED`、`ZCODE_VENDOR_ACTIONS_DISABLED` 与 `MARKETPLACE_AUTO_REFRESH_DISABLED` 的硬禁用语义。用户自行配置的模型端点、内置供应商目录、手动插件目录/下载遵循 `spec/vendor-disable.md` 的明确例外。
- 必须保持 `BOTS_DISABLED = true`、`PHONE_REMOTE_DISABLED = true` 与 `REMOTE_WORKSPACE_DISABLED = true`：消息平台 Bot（Telegram/微信/飞书 Lark）、手机远控与远程 workspace（SSH/WSL/Docker）全部硬禁用。不得恢复其服务装配、连接注册表、远程服务集合、启动预热或远程运行资产下载，也不得为它们新增常驻子进程、定时器、长轮询、WebSocket 重连、跨进程锁心跳或空闲缓存。仅支持本机桌面单机形态（本地窗口 + 本地 workspace）。具体规则、三层守卫与保留项见 `spec/remote-disable.md`。
- 必须保持 `DATA_SYNC_DISABLED = true` 与 `ZCODE_SITES_DISABLED = true`：Data Sync（跨设备配置同步）与 ZCode Sites 官方插件（含 `official-command-endpoint` 代理）硬禁用。不得恢复 `IUserConfigSyncService` / `IDeviceSyncStateService` 注册、Data Sync 页面入口、`zcode-site` 内置插件定义或 `/api/v1/sites` 代理；实现、协议与 i18n 保留供上游同步。
- 不得为上述禁用能力重新引入调用方：`packages/desktop/src/main/desktopRemoteSessions.ts` 的 `attachRemoteWorkspaceSessionHost` 必须保持无调用方；`createLocalServices` 与 `remoteWorkspaceServiceCollection` 的 `IBotsService` 注册必须留在守卫内；`packages/server` 的 `/api/connect-remote` 与 `/ws/remote/:id` 必须留在守卫内。普通 `/ws` 通道与 Web 模式入口属于保留能力，不得一并关闭。
- 上游同步（merge main）后必须复核：新增代码不得引用已被删除的厂商模块（ARMS 等），不得绕过上述硬禁用常量，也不得让 `packages/shared/src/env.ts` 中的常量值被回退。上游新功能常自带启动期后台工作（长轮询、锁心跳、常驻监听、预热），合并后必须确认这些能力要么在禁用域内、要么按 `spec/remote-disable.md` 的清单重新收口；只看着「服务被注册」不够，构造期的副作用（`parentPort.on("message")`、`setInterval`）同样要包进守卫。
- 禁用域的服务可能未注册，两类消费方的处理方式不同：同进程（Host/Main）用 `getOptional` 判断后再调用，`get(...)` 会立刻抛 `Service not registered`；跨进程（renderer → Host）无法探测注册状态，必须在调用点用禁用常量守卫，否则会等满 `ChannelServer` 超时（Host 侧 1000ms）才 reject，并留下 `Unknown channel` 噪声。
- 禁用能力的开关值以 `packages/shared/src/env.ts` 的编译期常量为准。纯 `.mjs` 构建脚本无法 import `.ts` 时，按仓库既有惯例保留自己的硬编码常量（如桌面自动更新的 `AUTO_UPDATE_HARD_DISABLED`），不要为此引入运行时读文件解析。同一决策落在多处常量时，改动一处必须核对其余各处，清单见对应 spec；任何一处都不得改读运行时环境变量。
- 不为已禁用能力或空闲状态新增常驻子进程、定时器、轮询、采样器或无用途的缓存。保留 scheduler 无待触发工作时自退、需要时唤醒的机制；窗口托盘驻留由用户设置决定，不由 scheduler 是否运行推断。
- 闲时任务属于官方 Coding Plan，必须在 Host、Desktop Main、scheduler 和 Agent CLI 全链路硬禁用：不装配服务、Repo、同步定时器或工具，不恢复、读取、轮询、派发、结算旧任务；旧 `off_peak_tasks` 行原样保留。普通 cron 自动化及共用 scheduler 的既有启动、自退机制继续可用。
- 保留闲时任务数据库表、列、索引和所有已发布迁移及其校验内容，确保旧版数据库可直接升级；禁用时跳过会修改旧闲时任务行的业务初始化修复。详见 `spec/vendor-disable.md`。
- 遥测和内存诊断关闭时，CLI 仍可用既有节拍维护 resident session，但不应为无消费者的资源样本采集 CPU/内存或创建采样标识。

## 命令与仓库结构

开工前运行 `node scripts/check-workspace-freshness.mjs` 检查基线。Node 版本以 `mise.toml` 为准。

以下命令从仓库根目录执行：

| 用途             | 命令                                                      |
| ---------------- | --------------------------------------------------------- |
| 类型检查         | `pnpm typecheck`                                          |
| Lint             | `pnpm lint` / `pnpm lint:fix`                             |
| 格式检查         | `pnpm fmt:check`                                          |
| 桌面开发         | `pnpm dev:desktop`                                        |
| Web 开发         | `pnpm dev:web`                                            |
| 提交前检查       | `pnpm verify:pre-push`（工作区、Lint、schema 与架构检查） |
| 架构检查         | `pnpm architecture:check --changed`                       |
| 模块阅读包       | `pnpm architecture:context <module-id>`                   |
| 未使用依赖与导出 | `pnpm knip`                                               |
| 导出引用查询     | `pnpm dep:refs --list-exports <file>`                     |

App 业务单测已退役，不新增或恢复 App 业务单测 test/spec 或 `contract.test.ts`；保留 CLI、CUA、E2E、浏览器验收和工程门禁测试。工程 Vitest 使用 `pnpm test:engineering <文件>`，push 自动运行 `pnpm test:engineering:affected --scope push`，CLI/CUA 使用各包独立入口，不默认全量。范围见 [测试规格](docs/testing/unit-test-quality.md)，推送合同见 [pre-push 说明](docs/testing/pre-push-hook.md)。

静态检查入口以当前 `package.json` 为准；本项目修改后的验证不运行 App 单测、E2E 或制品构建，工程测试链路按 `pnpm test:engineering` 或受影响选择执行。

- `packages/desktop`：Electron main、host、renderer。
- `packages/web`、`packages/server`：Web 客户端与服务端。
- `packages/ui`：共享 React 组件、hooks 与 Zustand store。
- `packages/services`：业务服务；`packages/rpc`：RPC 框架。
- `packages/shared`：共享协议与类型；`packages/client`：Agent 客户端 SDK。
- `apps/zcode-cli`：Agent CLI 与运行时。
- `CONTEXT.md`：插件商店领域词汇；修改相关 UI 前阅读。
- `DESIGN.md`：UI 设计规范；修改 UI 前阅读。

## 实现与验证

- 代码改动使用 `.agents/skills/architecture-governance/SKILL.md`，先运行架构检查，再读取目标模块的受控上下文。
- 避免重复状态和多条写入路径。明确唯一所有者、接口、依赖方向、事件顺序与幂等边界，不能用超时掩盖同步问题。
- 有行为改动时先在对应 spec 记录正反路径、状态边界和验收场景；交互改动写明人工验收步骤。App 行为改动先更新 spec 并确定 E2E 或可重复运行时场景；工程工具、CLI/CUA 先补回归测试。本项目修改后执行静态检查，不启动应用、E2E 或制品构建；需要验证工程测试链路时运行 `pnpm test:engineering` 或受影响选择，未执行或环境受限时如实说明。
- 修复 bug 时用中文注释说明原因和修复依据。发现设计缺陷时先与用户对齐，不不断增加兜底分支。
- PR 描述须说明背景、设计意图与修改前后行为；包含 bugfix 时逐项说明触发场景、根因证据、修复机制及回归验证，并尽量关联已有工单链接。未确认的根因或引入提交如实标注，不根据模块或时间接近推断归因。
- 涉及状态、时序、远端或异步同步的方案，用图展示所有者及事件顺序。
- 每次修改后执行 `pnpm typecheck`、`pnpm lint`、`pnpm fmt:check`、`pnpm architecture:check --changed` 和 `git diff --check`，报告真实结果，不将已有失败写成通过。`pnpm typecheck` 是允许的现有检查流程；Desktop Main 改动另用 `pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit` 静态核对，并区分其已有错误与新增错误。
- CI 的 Typecheck 门禁在根类型检查后执行 Desktop Main `tsc --noEmit`。CLI bootstrap 的直接检查依赖未入库的 workspace 声明产物，建立无构建的干净检出检查入口前，不把本地偶然存在的 `dist` 作为 CI 前提。
- 每次修改后对本次变更链路做静态消融实验：逐项审视新增或保留的条件、参数、状态、封装和依赖，尝试去掉无必要部分；核对调用点和行为边界后重跑静态检查，记录保留理由及净代码变化。不得借消融扩大到无关模块或新增兜底层。
- 修改 React 组件或 hooks 后，必须运行 `pnpm lint`（Oxlint），检查 `react/exhaustive-deps` 和 `react/rules-of-hooks`。复核本次改动新增及相关的缺失、多余、不稳定依赖与调用位置诊断，不能因仅告警或退出码为 0 就忽略，也不机械补齐整个对象依赖或禁用规则。被根配置忽略的文件须按 [React Hooks 检查](docs/testing/react-hooks-lint.md) 补做专项扫描；渲染问题仍须运行时验证。
- 使用异步文件和网络 IO；跨包导入使用公开入口，遵守现有路径别名。
- 禁止 UI 直接调用 Repo、Service 引用 Runtime 具体实现、跨域导入实现细节及循环依赖。

## UI 与平台边界

- 遵守 `DESIGN.md`，复用已有组件，兼顾桌面与 Web 的布局、交互、主题和国际化。
- 组件通过 `packages/ui/src/hooks/` 访问服务；平台操作通过 `IPlatformService`（`packages/shared/src/platform.ts`），不直接调用 `window.zcode`。
- 通过依赖注入处理 Desktop 与 Web、本地环境的差异，并兼顾 Windows、macOS 和 Linux。
- Zustand 状态位于 `packages/ui/src/store/`。广播同步的主题、语言等字段需要防止回环；UI 局部状态不应被误当作服务端事实。
- hooks 中含 JSX 的文件使用 `.tsx`。

## 进程、协议与远程控制

- Desktop app 通过 stdio 与 Agent 通信。协议改动同步更新 `packages/shared/src/zcode-protocol/index.ts`，提供严格类型与运行时校验。
- Main 负责窗口、原生操作、进程调度和消息转发，不承载 task/session 业务状态。
- 每个窗口使用一个 window-scoped Local Host；本地 workspace 共享该 Host。远程 workspace 已硬禁用，不再新建窗口内连接注册表，也不另建 Desktop Remote Host。
- 手机远控与外部 relay 附件接管已硬禁用（`PHONE_REMOTE_DISABLED`）：不得新增调用 `attachRemoteWorkspaceSessionHost` 的入口，不得恢复 `web-remote-replayable` 的接入语义。
- `desktop-continuous` 保留为本地链路；新增本地内部调用方（如 Extension Host）只可复用既有 connection scope 的身份、握手和释放边界。禁止为两种模式新增远程 workspace、手机或 relay 接入；`web-remote-replayable` 的既有协议判断保留，不向新增扩展调用方开放。修改 stream、snapshot 或 queue 时只覆盖本地链路，不删除既有边界判断。
- 已接受的 busy/running 输入由 CLI/runtime `CommandInbox` 串行 admission；Renderer 只保留未提交草稿与 pending optimistic overlay，Host owner/lease 负责路由。
- 保留 owner/lease、跨 Host 路由和 stale run 防护，不能仅根据单一路径删除边界判断。

## Workspace Identity

- `workspaceIdentity` 用于身份隔离，`workspacePath` 用于文件操作、命令 cwd、Git 和路径展示。
- 身份 key 统一为 `workspaceIdentity?.trim() || workspacePath`，适用于去重、绑定、缓存、队列、持久化和请求关联。
- `workspaceIdentity` 与 `remoteSessionId` 的贯通逻辑作为保留实现存在（本地链路仍使用 identity）；不得据此恢复远程 workspace 或手机远控的接入，也不得仅按路径匹配。
- 新接口保留本地路径 fallback；身份复用现有构造和解析工具，不在业务代码中手写格式。

## 日志

- UI 使用 `packages/ui/src/logger.ts`，不直接使用 `console.log` 或 `window.zcode?.log`。
- Agent/session/runtime 相关服务日志使用 `createServiceLogger(scope)`（`packages/services/src/logger/serviceLogger.ts`）。
- `debug` 用于协议原始数据、流式 chunk 和逐条工具更新等高频诊断，生产环境不落盘。
- `info` 用于进程和会话生命周期、权限结果、一次性初始化等生产可用事件。
- `warn` 用于可恢复异常；`error` 用于崩溃、握手失败、鉴权丢失等不可恢复错误。
- 不在日志、示例或提交中写入凭据、真实用户数据和内部服务地址。
