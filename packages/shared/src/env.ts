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

// 产品边界见根目录 CUSTOMIZATION.md。构建时固定，部署环境和历史配置不得覆盖。
export const ZCODE_TELEMETRY_ENABLED: boolean = false;
export const ZCODE_VENDOR_ACTIONS_DISABLED: boolean = true;
export const CODING_PLAN_DISABLED: boolean = true;
export const MEMORY_DIAGNOSTICS_ENABLED: boolean = false;
export const REMOTE_ROLLOUT_DISABLED: boolean = true;
// 仅隐藏新增供应商模板，随包规则仍用于模型校验与旧配置兼容。
export const BUILTIN_PROVIDER_TEMPLATES_DISABLED: boolean = true;
// 保留用户手动刷新与下载。
export const MARKETPLACE_AUTO_REFRESH_DISABLED: boolean = true;
// 本分支重新启用自绑消息平台 Bot（免官方账号/Coding Plan，无已启用通道 Bot 时零后台占用）、
// 自控远程工作区（SSH / WSL / Docker）与本地点对点 Data Sync。
// 手机远控、Coding Plan、遥测、ZCode Sites、自动更新等继续保持永久禁用。
export const BOTS_DISABLED: boolean = false;
export const PHONE_REMOTE_DISABLED: boolean = true;
export const REMOTE_WORKSPACE_DISABLED: boolean = false;
export const DATA_SYNC_DISABLED: boolean = false;
export const ZCODE_SITES_DISABLED: boolean = true;

/** 数仓事件上报端点：由运行时环境变量提供，未配置即停用，构建产物不内嵌。 */
export const ZCODE_TELEMETRY_REPORT_ENDPOINT =
  typeof process !== "undefined" ? (process.env.ZCODE_TELEMETRY_REPORT_ENDPOINT ?? "") : "";

/** ARMS RUM 接入端点：由运行时环境变量提供，未配置即停用，构建产物不内嵌。 */
export const ZCODE_ARMS_RUM_ENDPOINT =
  typeof process !== "undefined" ? (process.env.ZCODE_ARMS_RUM_ENDPOINT ?? "") : "";

/** 厂商自动更新永久禁用。 */
export const ZCODE_AUTO_UPDATE_ENABLED: boolean = false;

/**
 * 桌面端系统壳层集成永久禁用：不向操作系统注册文件关联（fileAssociations）、
 * 文件夹右键菜单（Windows 注册表 / macOS Finder Service）与 zcode:// 协议，
 * 也不承接外部文件打开或 zcode:// 深链路由；仅保留纯命令行 --open-workspace 与应用内只读文件打开。
 */
export const OS_SHELL_INTEGRATION_DISABLED: boolean = true;

/** 将本地运行态与编译期 ZCODE_ENV 映射为 ARMS 控制台识别的上报环境标签 */
export function mapZCodeEnvToArmsRumEnv(runtimeEnv: ZCodeRuntimeEnv): ArmsRumEnv {
  return runtimeEnv !== "development" && ZCODE_ENV === "production" ? "prod" : "local";
}
