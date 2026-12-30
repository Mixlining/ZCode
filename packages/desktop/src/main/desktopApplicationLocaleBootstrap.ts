import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isLocale } from "@zcode/shared";
import type { Locale } from "@zcode/shared";

/**
 * 与 settingService 的 resolveUserHomeDir 保持同一优先级：独立 Dev 实例用 ZCODE_DESKTOP_HOME_DIR，
 * 否则用 HOME / USERPROFILE。不能直接用 os.homedir()，否则隔离实例会读到真实用户的设置。
 */
function resolveBootstrapHomeDir(): string {
  const envHome =
    process.env.ZCODE_DESKTOP_HOME_DIR?.trim() ||
    process.env.HOME?.trim() ||
    process.env.USERPROFILE?.trim();
  return envHome && envHome.length > 0 ? envHome : homedir();
}

export function resolveApplicationLocaleBootstrapSettingsFile(
  homePath: string = resolveBootstrapHomeDir(),
): string {
  return join(homePath, ".zcode", "v2", "setting.json");
}

export function extractBootstrapApplicationLocale(rawValue: unknown): Locale | undefined {
  if (!rawValue || typeof rawValue !== "object" || Array.isArray(rawValue)) {
    return undefined;
  }
  const rawLocale = (rawValue as Record<string, unknown>).locale;
  if (isLocale(rawLocale)) {
    return rawLocale;
  }
  // 未受支持的旧/未知语言字符串直接回落英文，与 appSettingsSchema.catch("en-US") 保持一致。
  if (typeof rawLocale === "string" && rawLocale.trim().length > 0) {
    return "en-US";
  }
  return undefined;
}

/**
 * 在 Main 模块加载时同步读取持久化的界面语言，作为 currentApplicationLocale 的初值。
 *
 * bug 原因：currentApplicationLocale 以前初值是 DEFAULT_LOCALE(zh-CN)，要等 whenReady 里
 * 异步 settingService.get() 完成才赋值；而远控等后台请求在模块加载时就启动，
 * 于是 UI 语言为 en-US 的用户冷启动第一个请求带 X-Client-Language=zh-CN。
 * setting.json 只有几 KB，同步读取对启动耗时影响可忽略（同 dataBaseDir / 硬件加速的早期 bootstrap）。
 * 文件不存在（首次启动）或读失败时返回 undefined，由调用方在 app ready 后用系统语言确定。
 */
export function readBootstrapApplicationLocale(
  settingsFile: string = resolveApplicationLocaleBootstrapSettingsFile(),
): Locale | undefined {
  if (!existsSync(settingsFile)) {
    return undefined;
  }
  try {
    return extractBootstrapApplicationLocale(JSON.parse(readFileSync(settingsFile, "utf-8")));
  } catch {
    return undefined;
  }
}
