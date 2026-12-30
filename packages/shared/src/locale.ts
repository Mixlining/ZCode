import { SUPPORTED_LOCALES, type Locale, type LocalePreference } from "./protocol.js";

/**
 * 各语言的本名，用于语言选择 UI；不进 i18n 文案表，任何界面语言下都显示本名。
 */
export const LOCALE_NATIVE_NAMES: Record<Locale, string> = {
  "zh-CN": "简体中文",
  "en-US": "English",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function isLocalePreference(value: unknown): value is LocalePreference {
  return value === "system" || isLocale(value);
}

/**
 * 把系统/浏览器语言标签（如 navigator.language、app.getLocale()、Intl locale）映射到支持的界面语言。
 * 「跟随系统」统一走这里：zh*→zh-CN（含繁体），其它和空值一律→en-US。
 */
export function resolveLocaleFromLanguageTag(tag: string | null | undefined): Locale {
  const lower = tag?.trim().toLowerCase().replaceAll("_", "-") ?? "";
  const primary = lower.split("-").filter(Boolean)[0] ?? "";
  return primary === "zh" ? "zh-CN" : "en-US";
}

/**
 * 保留导出以兼容上游存量两语调用点（减少合并冲突）：中文走中文，其它语言一律走英文。
 */
export function toZhOrEnLocale(locale: Locale | null | undefined): "zh-CN" | "en-US" {
  return locale === "zh-CN" ? "zh-CN" : "en-US";
}
