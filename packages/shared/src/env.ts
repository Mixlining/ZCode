import type { ZCodeRuntimeEnv } from "./runtimeEnv.js";

export type ZCodeEnv = "test" | "production";
/** 安装包身份：决定应用名、app id、Electron 数据目录与更新策略；与后端环境 `ZCodeEnv` 是两个轴。 */
export type ZCodeProductFlavor = "production" | "preview";
export type ArmsRumEnv = "local" | "prod";

// 非构建环境（如 e2e 测试的 mocha）下 define 不存在，用 typeof 检查 + fallback 避免 ReferenceError
declare const __ZCODE_ENV__: string;
declare const __ZCODE_PRODUCT_FLAVOR__: string;

export function normalizeZCodeEnv(value: string | undefined): ZCodeEnv {
  return value?.trim().toLowerCase() === "production" ? "production" : "test";
}

export const ZCODE_ENV = normalizeZCodeEnv(
  typeof __ZCODE_ENV__ !== "undefined" ? __ZCODE_ENV__ : undefined,
);

/**
 * 身份缺省跟随后端环境（test → preview，production → production）。
 * 桌面构建通过 `ZCODE_PREVIEW_IDENTITY=1` 显式注入 preview，得到连接生产后端的 Preview 包；
 * 未注入 define 的 bundle（web、CLI、测试）沿用旧的单轴语义。
 */
export function normalizeZCodeProductFlavor(
  value: string | undefined,
  zcodeEnv: ZCodeEnv,
): ZCodeProductFlavor {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "production" || normalized === "preview") {
    return normalized;
  }
  return zcodeEnv === "production" ? "production" : "preview";
}

export const ZCODE_PRODUCT_FLAVOR = normalizeZCodeProductFlavor(
  typeof __ZCODE_PRODUCT_FLAVOR__ !== "undefined" ? __ZCODE_PRODUCT_FLAVOR__ : undefined,
  ZCODE_ENV,
);
export const ZCODE_APP_VERSION_ENV = "ZCODE_APP_VERSION" as const;
export const ZCODE_BUILD_COMMIT_ID_ENV = "ZCODE_BUILD_COMMIT_ID" as const;
/**
 * Desktop 启动 Agent 子进程时写入的当前界面语言（BCP-47），供 Agent 模型请求的 X-Client-Language。
 * Agent 进程 Intl 只代表系统语言（Dock 启动无 LANG 时回退 en-US），所以由 Host 在 spawn 时显式下发；
 * 规则见 apps/zcode-cli/docs/design/v2/model/README.md。
 */
export const ZCODE_CLIENT_LANGUAGE_ENV = "ZCODE_CLIENT_LANGUAGE" as const;

// ── 运行时环境变量（不经过编译打包，启动时从 process.env 读取） ──
// 启用调试模式，值为 inspect-brk 的端口号，如 ZCODE_DEBUG=9230
export const RUNTIME_ZCODE_DEBUG =
  typeof process !== "undefined" ? process.env.ZCODE_DEBUG : undefined;

// 本文件的硬禁用布尔常量表达本构建的**永久产品边界**，不是临时开关：这些能力不会恢复，
// 后续改动无需为「将来打开」预留入口、参数、分支或迁移，也不要写「恢复时改回」这类说明。
// 被禁用能力的实现、组件、协议与 i18n 文案一律保留——理由不是留待恢复，而是降低同步上游的
// 成本：上游仍在改这些文件，删除会让每次合并都产生 modify/delete 冲突。约束见
// spec/vendor-disable.md 的「禁用是永久的」。唯一例外是 MEMORY_DIAGNOSTICS_ENABLED：
// 它是排查内存增长的本地取证开关，按需临时置 true。以上常量都不得改读运行时环境变量。

// 硬禁用：本仓库按配置关闭全部遥测出网（数仓事件与 ARMS RUM），并完全忽略运行时环境变量——
// 即使部署环境注入了端点也不启用。各出口另有自己的初始化层守卫（services 的 telemetryCore
// 等；desktop main 的 ARMS 启动模块已删除）。
export const ZCODE_TELEMETRY_ENABLED: boolean = false;

// 硬禁用：会话分享、反馈工单与附件上传、帮助/社区/产品文档/更新日志外链的底层调用直接返回空或
// 错误（界面与入口保留）。这些调用都会把请求发往厂商服务，本构建不再使用。
export const ZCODE_VENDOR_ACTIONS_DISABLED: boolean = true;

// 硬禁用：本构建只支持自带 API Key 接入，不再提供 ZCode 官方套餐（Z.ai / BigModel Coding Plan）。
// 三层同时收口：① 入口层——套餐页、套餐登录、模板选择器套餐模板、用量面板套餐 tab、侧边栏套餐
// 额度与等级徽章、会话额度横幅与重置提醒、启动登录门禁与自动引导都不再出现，Z.ai / BigModel
// 登录入口一并隐藏；② 服务边界——权益、额度、商品、定价、支付、订单、协议查询一律返回空值，
// 不请求厂商；③ 启动恢复——不恢复旧 OAuth 会话，账号来源解析不再认本地 OAuth 凭据，模型请求
// 也不再经官方网关改写到 zcode.z.ai。组件、i18n 与底层服务全部保留，仅加守卫
// （自动引导另有 OccupationOnboarding 的 AUTO_ONBOARDING_DISABLED，测试期登录门禁另见
// rootStartupGate）。目录类例外见 spec/vendor-disable.md。
export const CODING_PLAN_DISABLED: boolean = true;

// 硬关闭：内存诊断采样器（renderer / host / scheduler / agent CLI 四个进程各自的定时采样与本地
// 日志）默认不启动。它们是排查内存增长的取证手段，需要在排查时把这里改成 true 再复现。
export const MEMORY_DIAGNOSTICS_ENABLED: boolean = false;

// 硬禁用：不再拉取远端灰度配置及公共客户端配置（/api/v1/client/configs 全部请求与内置
// 供应商 CDN 在线同步均停用）。动态工作流既不读远端也不读环境变量，缺省 onDemand（「通过命令启用」），
// 用户可在设置里改档（见 spec/vendor-disable.md 的变动历史与 spec/upstream-3.16.2-merge.md）。
export const REMOTE_ROLLOUT_DISABLED: boolean = true;

// 硬禁用：添加模型供应商时隐藏全部内置模板（含官方与第三方 34 个模板），仅保留自定义 API 接入。
// 底层仍只读随包本地静态 config/provider/zcode-builtin.json，确保自定义模型协议校验与已保存旧配置兼容；
// 模板选择器源码保留以降低同步上游成本。详见 spec/vendor-disable.md。
export const BUILTIN_PROVIDER_TEMPLATES_DISABLED: boolean = true;

// 硬禁用：官方商店进入页面时的目录自动刷新（保留手动刷新入口）。它会在每次进入商店页发一次
// 厂商目录请求。
export const MARKETPLACE_AUTO_REFRESH_DISABLED: boolean = true;

// 硬禁用：消息平台 Bot 域（Telegram / 微信 / 飞书 Lark）。本构建只做本机单机形态，不需要这些
// 远程 Bot。三层同时收口：① 入口层——Bot 设置与 Web 远控入口保留可见但点击无反应；
// ② 服务边界——createLocalServices 与 remoteWorkspaceServiceCollection 都不注册 IBotsService，
// 因而不再构造 BotsRepo、Provider 适配器与内部集合；③ 启动恢复——不执行三类 Provider 的
// refresh() 与 ensureBotStorageMigrated()，启动期不读取 Bot 配置与状态。实现、协议与 i18n
// 全部保留，仅加守卫；详见 spec/remote-disable.md。
export const BOTS_DISABLED: boolean = true;

// 硬禁用：手机远控链路。外部 relay、配对与二维码在上游服务，本仓库内的接缝是
// attachRemoteWorkspaceSessionHost 的附件接管、Host 的 remote + web-remote-replayable 附件，
// 以及 packages/server 的 /ws、/api/connect-remote、/ws/remote/:id 路由。禁用后不建立
// replayable 通道、不接受手机附件；详见 spec/remote-disable.md。
export const PHONE_REMOTE_DISABLED: boolean = true;

// 硬禁用：远程 workspace（SSH / WSL / Docker）。本构建只服务本地 workspace，不创建远程连接
// 注册表、不装配远程服务集合、不触发远程运行资产下载（cdn-zcode.z.ai），启动期也不恢复历史
// 远程连接。workspaceIdentity / remoteSessionId 的贯通逻辑保留（本地链路仍在用 identity）。
// 详见 spec/remote-disable.md。
export const REMOTE_WORKSPACE_DISABLED: boolean = true;

// 硬禁用：Data Sync（跨设备配置同步）。它把技能、MCP、插件、子代理、命令与钩子同步到远端
// 设备，本构建只做本机单机形态，没有合法的同步目标。禁用后不注册 IUserConfigSyncService /
// IDeviceSyncStateService，不挂载 Data Sync 页面与入口；协议通道与实现保留供上游同步。
// 详见 spec/remote-disable.md。
export const DATA_SYNC_DISABLED: boolean = true;

// 硬禁用：ZCode Sites 官方内置插件。插件命令经 official-command-endpoint 代理访问
// /api/v1/sites，并依赖厂商官方鉴权；本构建只支持自带 API Key 接入。禁用后不产出
// zcode-site 内置插件定义、不创建代理端点、不挂载 Sites 面板；插件包与协议保留。
// 详见 spec/vendor-disable.md。
export const ZCODE_SITES_DISABLED: boolean = true;

/** 数仓事件上报端点：由运行时环境变量提供，未配置即停用，构建产物不内嵌。 */
export const ZCODE_TELEMETRY_REPORT_ENDPOINT =
  typeof process !== "undefined" ? (process.env.ZCODE_TELEMETRY_REPORT_ENDPOINT ?? "") : "";

/** ARMS RUM 接入端点：由运行时环境变量提供，未配置即停用，构建产物不内嵌。 */
export const ZCODE_ARMS_RUM_ENDPOINT =
  typeof process !== "undefined" ? (process.env.ZCODE_ARMS_RUM_ENDPOINT ?? "") : "";

/** 厂商自动更新永久禁用。 */
export const ZCODE_AUTO_UPDATE_ENABLED: boolean = false;

/** 将本地运行态与编译期 ZCODE_ENV 映射为 ARMS 控制台识别的上报环境标签 */
export function mapZCodeEnvToArmsRumEnv(runtimeEnv: ZCodeRuntimeEnv): ArmsRumEnv {
  return runtimeEnv !== "development" && ZCODE_ENV === "production" ? "prod" : "local";
}
