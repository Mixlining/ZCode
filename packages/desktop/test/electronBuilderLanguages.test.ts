import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@zcode/shared";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("语言包白名单按各平台的文件名书写，macOS 不会把 lproj 全部删掉", async () => {
  vi.stubEnv("ZCODE_TARGET_OS", "darwin");
  const { default: config } = await import("../electron-builder.config.js");

  // Windows/Linux：locales/<name>.pak
  expect(config.electronLanguages).toEqual(["en-US", "zh-CN"]);
  // macOS：Electron Framework.framework/Resources/<name>.lproj
  expect(config.mac?.electronLanguages).toEqual(["en", "zh_CN"]);
});

it("界面语言与 UI 文案表仅保留简体中文与英文", () => {
  expect(SUPPORTED_LOCALES).toEqual(["zh-CN", "en-US"]);

  const localesDir = resolve(import.meta.dirname, "../../ui/src/i18n/locales");
  expect(readdirSync(localesDir).sort()).toEqual(["en-US.ts", "zh-CN.ts"]);
});
