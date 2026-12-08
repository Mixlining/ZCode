# 远程连接与 Bot 硬禁用

## 产品规则

v4.2.0 新增的混合 worktree 路由（`createManagedWorktreeRouter`、`syncSources()`、`forgetSource()`）与手机端「一键更新远端」（`remoteProjectConnection.updateHost`）归入远程域硬禁用：

- `REMOTE_WORKSPACE_DISABLED = true`：`packages/desktop/src/host/index.ts` 将 `createManagedWorktreeRouter` 装配及其状态同步/遗忘调用留在 `!REMOTE_WORKSPACE_DISABLED` 守卫内，主机 `IManagedWorktreeService` 直接保留本地 `localManagedWorktrees`，不构造跨 Source 的路由器或状态缓存；`windowHostSessionsIndexObserver.ts` 新增的 `isZBotDispatchClientId` 识别仍在 `notificationRuns !== null`（`!PHONE_REMOTE_DISABLED`）守卫内生效。
- `REMOTE_WORKSPACE_DISABLED = true || PHONE_REMOTE_DISABLED = true`：`packages/desktop/src/host/index.ts` 的 `remoteProjectConnection.updateHost` 处理器在入口直接拒绝 `remote-project.update-unavailable`。

v4.0.0 新增桌面侧边栏项目顺序向手机远控的同步链路，以及 Composer 连接切换时的远程源服务器供应状态探测，均受对应常量硬禁用：

- `PHONE_REMOTE_DISABLED = true`：`ProjectDirectoryProvider.tsx` 与 `useProjectDisplayOrderSync.ts` 在源头跳过上报；`desktop/src/host/index.ts` 不向 `createAttachmentService` 注入 `onProjectDisplayOrder` 写 `webRemoteProjectTreeActivity`，避免空闲内存投影与无用 IPC。
- `REMOTE_WORKSPACE_DISABLED = true`：`useComposerConnectionSwitch.ts` 在调用 `base.providerProvisioningStatusService.getStatus(...)` 前检查 `!REMOTE_WORKSPACE_DISABLED`，防止遗留远端标识触发 1000ms `Unknown channel` 超时。

v3.17.2 新增远端草稿项目门禁与 fork 归属修复实现，仍不授权远程入口或服务装配。
`0010_remote_task_ownership` 保留登记、表级备份与原始校验输入，
`REMOTE_WORKSPACE_DISABLED` 时业务 apply 源头返回，不扫描/改写历史远端任务归属。
本地首次归属、fork 与合法未归类 NULL 语义保持；人工验收场景见
`spec/upstream-3.17.2-merge.md`。

v3.15.1 新增的 Server 类型远程 workspace 同样受 `REMOTE_WORKSPACE_DISABLED` 约束：连接入口、服务集合、topic resource relay、工作流设置推送及其对象构造和监听注册均不可绕过守卫。普通本机 Web server `/ws` 保留。新增远控与 Bot 实现保留供同步上游，但不恢复装配、预热、轮询或附件接管。

v3.16.1 新增的 Source Server 启动重连批次、`SourceServerConnectionManager` / `SourceServerDirectory`、`remoteDevices` 设置页、`useSourceServerUpdateNotifications` 订阅与 Web `/remote/*` 路由全部属于远程域：不构造、不订阅、不显示、404，详见 `spec/upstream-3.16.1-merge.md`。

v3.17.1 新增的手机推送、手机日志拉取、Data Sync 与 provisioning lane 同样属于远程域：

- 手机推送：`MobilePushConnection` 的 60 秒 `setInterval` 资格轮询与 `/api/v1/remote/notification/*`
  上报在 `PHONE_REMOTE_DISABLED` 下不启动；不接 `onMobilePushRun` / `onMobilePushEvent`，
  不注册 `powerMonitor` 恢复刷新与退出 dispose。
- 手机日志：`PullMobileLogs` 命令入口直接返回，不创建 `MobileLogSink`、不落盘 `logs/mobile`。
- Data Sync：新增 `DATA_SYNC_DISABLED = true`；`IUserConfigSyncService` 与
  `IDeviceSyncStateService` 不注册，Data Sync 页面与入口不挂载，跨进程调用点在调用前用常量判断。
- provisioning lane 与 `IDeviceSyncStateService` 的注册与构造保持在
  `REMOTE_WORKSPACE_DISABLED` 守卫内。
- `attachRemoteWorkspaceSessionHost` 不注入附件桥（桥内调用点因依赖缺失不可达）；Source Server 服务集合与启动重连继续不构造。

本构建只支持**本机桌面单机**形态：一个窗口对应一个 window-scoped Local Host，只服务本地
workspace。不再提供手机远控、远程 workspace（SSH / WSL / Docker）与消息平台 Bot
（Telegram / 微信 / 飞书 Lark）能力，也不为它们保留任何常驻进程、定时器、长轮询、
WebSocket 重连、跨进程锁心跳或空闲状态缓存。

这条规则由 `packages/shared/src/env.ts` 里的常量表达。它们都是**编译期硬编码**的布尔常量，
不读取运行时环境变量，因此部署环境注入端点或用户配置凭据都无法重新启用：

| 常量                        | 值     | 负责的范围                                                                            |
| --------------------------- | ------ | ------------------------------------------------------------------------------------- |
| `BOTS_DISABLED`             | `true` | 消息平台 Bot 域：服务装配、启动预热、投递与远端桥接                                   |
| `PHONE_REMOTE_DISABLED`     | `true` | 手机远控链路：外部 relay 附件接管、`web-remote-replayable` 通道、推送与移动端日志拉取 |
| `REMOTE_WORKSPACE_DISABLED` | `true` | 远程 workspace：连接注册表、远程服务集合、远程运行资产下载                            |
| `DATA_SYNC_DISABLED`        | `true` | Data Sync：跨设备配置同步服务、页面与协议通道                                         |

与 `CODING_PLAN_DISABLED` 等既有常量一致：组件、服务、协议与 i18n 文案**全部保留**，只加守卫。
保留实现不是为了将来恢复（这些能力永不恢复），而是为了降低同步上游的成本：
删除实现会让上游对这些文件的每次改动都变成 modify/delete 冲突。保留与修改的通用约束见
`spec/vendor-disable.md` 的「禁用是永久的」一节。

`packages/desktop/src/main/attachRemoteWorkspaceSessionHost` 在合并前已无任何调用方（手机
relay 是本仓库之外的上游服务）。禁用后 Main **不得向
`createWebRemoteControlSharedHostAttachments` 注入该依赖**：桥内保留调用点，但依赖缺失时
直接抛 `REMOTE_SESSION_MISSING`，因此不可达。新增注入或新增调用方即视为破坏本约束。

## 三层边界

与 `spec/vendor-disable.md` 同构：禁用一个产品域必须同时在**三层**收口。只做界面隐藏会留下
后台请求与常驻资源，只做服务边界会留下无效入口与误导性界面。

```text
1. 入口层   UI 入口 / IPC / 桌面命令 / Web `?remote=` / server HTTP 路由
                 │  能力探测与命令执行都在这里直接返回，不建连、不发请求
                 ▼
2. 服务边界 服务集合装配 / Bot 服务 / 远程连接注册表 / 远程 workspace 服务集合
                 │  不注册服务、不构造对象、不建连、不写 warn/error 噪声
                 ▼
3. 启动恢复 服务构造期的预热、存储迁移、重连恢复、资产下载
                 │  不预热、不迁移、不重连、不下载
                 ▼
```

### 1. 入口层

- UI 远程连接入口（`useRemoteConnectionEntryVisibility` 的消费方：`ChatEmptyState`、
  `WorkspaceSidebar`、`useRemoteWorkspaceHistory`）**保持可见**，但点击后在动作入口直接
  return，不打开连接对话框、不发起连接请求。入口可见性策略本身不变（仍受其自身能力探测约束）。
- Bot 入口（Bot 设置弹窗、Web 远控弹窗与其触发按钮）同样**保持可见**，点击后在入口处
  直接 return，不挂载对话框、不启动其轮询。
- 桌面 Main 的 `PlatformChannels.ConnectRemote` 系列 IPC 在处理器体内先返回中性值，
  不解析连接目标、不启动 SSH / WSL / Docker 探测、不做远程资产安装。
- Web 客户端的 `?remote=<id>` 分支忽略该参数，不建立 `/ws/remote/:id` 连接。
- `packages/server` 的 `/api/connect-remote` 与 `/ws/remote/:id` 在守卫内直接返回
  / 关闭连接，不创建远程后端、不桥接远程 services。**注意**：普通 `/ws`（浏览器
  terminal-client 通道，`web-remote-replayable` 只是它既有的客户端模式名）属于保留的
  Web 模式能力，**不得一并关闭**；`entry-http.js` 同时托管 `packages/web/dist`。
  `packages/server` 仍被桌面远程后端引用，禁用后其 `remote` 入口不再被调用，但**不删除包**。

### 2. 服务边界

`BOTS_DISABLED` 为真时：

- `createLocalServices` 不注册 `IBotsService`，因而不构造 `BotsRepo`、Provider 适配器
  与其内部 Map 集合。同进程消费方（Host/Main）用 `services.getOptional(IBotsService)`，
  取不到即跳过；跨进程消费方（renderer → Host）无法探测注册状态，必须在调用侧自行
  用 `BOTS_DISABLED` 守卫，否则会等满 `ChannelServer` 超时（1000ms）才拿到 reject，
  并在 Host 打一条 `Unknown channel`。本仓库里这类调用点是 `Root.tsx` 的两处
  `syncAppRuntimePreferences` 与 `useSettingService` 的一处。
- `BotsDialog` 全部 RPC 都在 `open` 之后触发，而入口 `WorkspaceWebRemoteControlTrigger`
  已提前返回，因此禁用时该组件不会挂载到发请求的状态。
- `remoteWorkspaceServiceCollection` 不注册 `IBotsService`；该集合末尾的 RPC 一致性
  校验按同一常量跳过 `botsService` 这一项，其余通道仍逐项校验，避免守卫掩盖真正的漏注册。
- Host 侧 `cronBotDelivery` 不订阅自动化投递；Bot 远端桥接（`botRemoteWorkspaceBridge`）
  不构造，`pendingRemoteReconnectsByKey` 等集合随之消失。
- Bot 远端桥接在构造时就会 `parentPort.on("message", onMessage)` 挂上一条常驻监听，
  因此守卫必须包住**构造**而不只是注册；禁用后该监听不再存在。

`PHONE_REMOTE_DISABLED` 为真时：

- `attachRemoteWorkspaceSessionHost` 拒绝手机附件接管，不设置
  `clientMode: "web-remote-replayable"`，不向 Host 发 `AttachServicePort`。
- Host 拒绝 `scope.kind === "remote"` 且 `clientMode === "web-remote-replayable"` 的附件请求；
  `desktop-continuous` 是远程 workspace 的语义，由 `REMOTE_WORKSPACE_DISABLED` 负责。

`REMOTE_WORKSPACE_DISABLED` 为真时：

- 窗口内不创建远程连接注册表，Main 不创建 `createRemoteWorkspaceSessionManager` 之外的
  连接状态；`createRemoteWorkspaceServiceCollection` 不被调用。
- 远程运行资产下载（`cdn-zcode.z.ai`）不再触发，`resolveRemoteAssetDirs` 不再被连接流程调用。
- `workspaceIdentity` 与 `remoteSessionId` 的贯通逻辑保留（本地链路仍在用 identity），
  但不再接受远程来源。

### 3. 启动恢复

- 不执行 Bot 的三类 Provider `refresh()` 与 `ensureBotStorageMigrated()`：禁用时
  `createBotsService` 根本不构造，因此启动期不再读取 Bot 配置与状态 JSON。
- 不恢复历史远程连接：不读取上次连接的 `RemoteTarget`、不重连、不重建远程会话。
  具体由 `useRemoteWorkspaceHistory` 把 `allowRemoteWorkspaceRestore` 收敛为 `false`
  （`canUseRemoteWorkspace && !REMOTE_WORKSPACE_DISABLED`），复用
  `restorePersistedRemoteWorkspaceSessions` 既有的「入口被隐藏时不恢复远程 tab」分支。
  `setting.json` 里的远程快照原样保留（与旧 `off_peak_tasks` 行同理，不删数据），
  本地 workspace tab 的恢复不受影响。
- 不触发远程资产下载与远程 bundle staging（见「构建产物」一节的新入口）。

### 资源零占用（不构造 / 不注册 / 不进入）

按 `spec/vendor-disable.md` 的「功能与资源」两维度要求，本域的落点：

- **不构造**：`IBotsService`、Bot 远端桥接、远程连接注册表、远程服务集合都不构造。
- **不注册常驻监听**：以下订阅的事件发送方都随本域一起禁用，订阅永不触发，因此在注册处跳过
  （判据即「发送方是否也存在」）：
  `useRemoteWorkspaceHistory` 的 `onRemoteSessionClosed` 与 `onBotRemoteWorkspaceReconnected`、
  `useReconnectingRemoteWorkspaceLogs` 的 `onRemoteConnectionLog`、
  `useBotBroadcastEffects` 的 `BOT_TASK_*` 广播订阅。
  这些事件的唯一发送方分别在 `desktopRemoteSessions.ts` 与 `botsService.ts` 内，都已不可达。
- **不进入**：`handleOpenRemoteConnection` 是打开连接弹窗的唯一收口（含工作区菜单与
  `\\wsl$` UNC 确认路径），在此 return 后弹窗永不挂载。弹窗挂载本身就会触发 SSH/WSL/Docker
  探测，而探测会 spawn `wsl.exe` / `docker` 子进程，所以必须在打开动作处拦，而不是在弹窗内判断。
- **纵深防御**：`IsDockerAvailable` / `ListWSLDistros` / `ListDockerContainers` /
  `ListSSHConfigAliases` 四个 IPC 一律返回中性值（`false` / `[]`），保证即使有未知调用方
  也不会 spawn 子进程或读取 SSH 配置；其余 `ConnectRemote` / `CancelPending` /
  `BindRemoteWorkspaceSessionContext` / `DisposeRemoteSession` 同样在入口返回或只操作空状态。
- **不空转**：禁用后不存在为远程/Bot 保留的定时器、轮询、重连或健康检查；上述订阅是唯一
  与它们相关的常驻监听，均已关掉。

## 状态所有者

| 状态                         | 唯一所有者                                           |
| ---------------------------- | ---------------------------------------------------- |
| 是否提供远程/Bot（产品开关） | `packages/shared/src/env.ts` 的编译期常量            |
| 连接目标与凭据事实           | 用户配置文件；禁用时不再被读取                       |
| Bot 配置与运行状态           | `BotsRepo`（禁用时不再构造）                         |
| 远程会话生命周期             | Main 的 remote session manager（禁用时不再接受来源） |

## 构建产物

运行时禁用必须同时停掉只服务远端/手机的构建产物：

- 不再 stage 远程 agent bundle。v3.16.1 上游删除了 `scripts/prepare-prebuilds.mjs`
  （连同其 `REMOTE_ASSETS_DISABLED` 早返回），远程资产 staging 的唯一入口变为
  `pnpm prepare:remote-assets` → `@zcode/server-cli stage:remote-assets`
  （`packages/zcode-server-cli/src/packaging/`：从镜像下载 Node 运行时、构建 server
  bundle、写入 mock CDN）。该入口按本域禁用整轮跳过（见「构建侧的同名开关」）；
  `scripts/bootstrap.mjs` 默认不再 stage 远程资产（仅 `--with-remote` 显式触发，
  该分支同样跳过）。本地桌面运行时不依赖远程 staging，`mock-cdn` 只是开发态可选
  离线缓存，缺失时正常运行。

**有意保留**（不可一并停掉，停掉会破坏保留能力）：

- `packages/server/dist/entry-http.js` 与 `scripts/build-zcode.mjs` 对它的断言：它同时是
  保留的 Web 模式入口（`http.ts` 的 `staticRoot` 由它托管 `packages/web/dist`），
  不只是手机链路入口。手机/远程 workspace 的收口改在路由层：`/api/connect-remote` 与
  `/ws/remote/:id` 加守卫，普通 `/ws`（浏览器 terminal-client 通道）保持可用。
- 本地桌面的 agent bundle staging（`packages/desktop/scripts/stage-agent-bundle.mjs`、
  `prepare-agent-node-bundle.mjs`）与 `bundle.mjs` 的 `requiredRuntimeModules` 断言：
  桌面打包态自身需要 `resources/glm/zcode.cjs`。

禁用后 `@larksuiteoapi/node-sdk` 仍是 workspace 声明依赖（Bot 实现保留），其
lockfile、`third-party/inventory.json` 与 `THIRD-PARTY-NOTICES.md` 记录保持不变。

## 验收场景

静态可验证：

1. `createLocalServices` 的 bots 注册位于 `!BOTS_DISABLED` 守卫内。
2. `remoteWorkspaceServiceCollection` 的 bots 注册位于同一守卫内。
3. `attachRemoteWorkspaceSessionHost` 在函数体首部对 `PHONE_REMOTE_DISABLED` 直接返回，
   且全仓库除定义与导出外无调用方；`desktop/src/host/index.ts` 的 `AttachServicePort`
   分支拒绝 `clientMode === "web-remote-replayable"`。
4. `packages/server/src/http.ts` 的 `/api/connect-remote` 与 `/ws/remote/:id` 位于
   `REMOTE_WORKSPACE_DISABLED` 守卫内；普通 `/ws` 路由不带该守卫（保留的 Web 模式）。
5. 远程连接动作入口在 `REMOTE_WORKSPACE_DISABLED` 为真时直接 return
   （`ChatEmptyState` 的菜单项与 `useRemoteWorkspaceHistory.connectRemoteWorkspaceTarget`）；
   `useRemoteConnectionEntryVisibility` 仍按自身可用性策略返回，不用于隐藏入口。
6. 远程资产 staging 入口（v3.16.1 起为 `@zcode/server-cli` 的 `stage:remote-assets`）在
   禁用时整轮跳过，不下载 Node 运行时、不产出 mock CDN；而 `scripts/build-zcode.mjs`
   仍断言 `entry-http.js`（Web 模式入口）。
7. 远程运行资产下载不可达：`resolveRemoteAssetDirs`（唯一触发 `cdn-zcode.z.ai` 的路径）
   只被 `createRemoteWorkspaceSession` 调用，而后者只经上述守卫过的入口到达；
   窗口重载触发的 `reattachRemoteWorkspaceSessionsForWindow` 只遍历空的
   `routesBySessionId`，不产生连接、定时器或网络请求。
   插件市场 CDN（`plugin-marketplaces.ts`、`featureSuggestedPrompts.ts`）属
   `spec/vendor-disable.md` 的保留例外，不受本约束影响。

运行时（人工）验证：

- 冷启动应用，进程列表无额外子进程；网络面板无 Telegram / 微信 / 飞书域名请求，
  无 relay WebSocket 连接，无 `cdn-zcode.z.ai` 请求。
- 空闲停留观察，CPU 无周期性占用（无长轮询与锁心跳）。
- Bot 配置与远程连接入口可见但点击无反应，不弹窗、不发起连接。

上述运行时场景只记录为人工验收清单，不在本项目修改流程中运行应用、单测或 E2E。

## 构建侧的同名开关

远程资产 staging 入口是 TypeScript：`packages/zcode-server-cli/src/packaging/stageRemoteAssetsCli.ts`
直接 import `packages/shared/src/env.ts` 的 `REMOTE_WORKSPACE_DISABLED`，并在入口第一行整轮返回。
代码里不再存在独立的 `REMOTE_ASSETS_DISABLED` 常量；v3.15.1 的旧 `scripts/prepare-prebuilds.mjs`
已随上游删除，其硬编码常量只保留在历史合并记录里。

同一决策落在多处时，**改动其中一处必须核对另一处**：`env.ts` 的
`REMOTE_WORKSPACE_DISABLED` 与 staging 入口的早返回。两者不一致的表现是远端资产
静默不生成——构建不报错、但产物缺资产，排查成本高，因此此处与上游同步清单都记这条。

不得把任一开关改写成读取运行时环境变量。

## 上游同步复核清单

v3.18.1 本地扩展的会话读取经用户裁决复用现有本地 connection scope（desktop-continuous），只用于 Host 内部本机会话访问；不新建远程/手机/relay attachment，不接入 web-remote-replayable。新 App 控制发现也在读旧远程目录前按 REMOTE_WORKSPACE_DISABLED 短路。详见 `spec/upstream-3.18.1-merge.md`。

每次把上游并入本分支后，除 `AGENTS.md` 的通用要求外，按此清单核对本 spec：

1. 三个常量值未被回退；`IBotsService` 的注册仍留在
   `createLocalServices` 与 `remoteWorkspaceServiceCollection` 的守卫内。
2. 上游新增代码若引用 `IBotsService`：同进程（Host/Main）用 `getOptional` 并容忍
   `undefined`（`get(...)` 会立刻抛 `Service not registered`）；跨进程（renderer 侧）
   必须在调用点加 `BOTS_DISABLED` 守卫，否则等满 1s 超时并留下 `Unknown channel` 噪声。
3. 远程资产 staging 入口（v3.16.1 起为 `stage:remote-assets` 调用链）的
   `stageRemoteAssetsCli.ts` 仍在 `REMOTE_WORKSPACE_DISABLED` 下整轮返回；
   上游若改写该入口，确认这一守卫没被合并冲掉。
4. Main 仍不向附件桥注入 `attachRemoteWorkspaceSessionHost`（桥内调用点因依赖缺失
   不可达）；`AttachServicePort` 的 `web-remote-replayable` 拒绝分支仍在。
5. `packages/server` 的 `/api/connect-remote` 与 `/ws/remote/:id` 守卫仍在，
   且普通 `/ws` 与 `entry-http.js` 未被一并关闭。
6. UI 侧 `REMOTE_WORKSPACE_DISABLED` 的启动恢复分支（`allowRemoteWorkspaceRestore`）
   仍在；否则断连态远程 tab 会被凭空拉回。
7. 上游若新增远程/Bot 的构建产物入口，同样要在本 spec 记录保留或停用决定。
8. 资源零占用：上述四个事件订阅在对应禁用常量为真时不注册；四个探测 IPC 返回中性值；
   `handleOpenRemoteConnection` 在 `REMOTE_WORKSPACE_DISABLED` 为真时不打开弹窗。
9. 全仓库无「只做半路拦截、源头仍会构造或进入」的远程/Bot 路径：新增入口必须在源头收口，
   否则视为违反 `spec/vendor-disable.md` 的两维度要求。

## 2026-10-25：Bot 展示与派生链路零工作

BOTS_DISABLED 同时约束聊天页 Bot Provider、群状态/成员姓名查询、投递重试、绑定群刷新、topic preparation、来源与投递按钮。禁用时不挂载业务 Provider/交互组件，不注册广播、窗口 focus、轮询，不读取 Bot 服务；普通聊天与旧历史均不得因 Bot 元数据启动这些流程。历史正文与持久化原样保留。原组件/协议保留以便合并上游，守卫必须在构造、挂载、订阅或派生之前。

上游合并必须复核 useBotGroupTask、useBotGroupMemberNames、useBotBoundGroups、useBotPrivateDeliveryRetry 和 BotGroupDeliveryProvider 的调用方；不能以 Host 服务未注册或结果为空代替 renderer 源头守卫。Timeline 不调用 Bot 准备消息的全历史扫描。

人工验收：打开普通任务、带 Bot metadata 的历史任务并持续输出/切换任务，无 Bot RPC、60 秒成员轮询、focus/广播订阅、来源投递操作及准备动画；普通内容和任务操作不变。只执行静态检查，不自动启动应用。

合并复核须包含 BotGroupDeliveryProvider、useBotGroupTask、useBotGroupMemberNames、useBotBoundGroups、useBotPrivateDeliveryRetry、topicPreparationRenderUnits 与 cronBotDelivery；禁用时 provider 不调用专用 hooks，hooks 不注册广播/focus/计时器或请求，投递不查询 Repo，旧消息普通正文与附件保留。
