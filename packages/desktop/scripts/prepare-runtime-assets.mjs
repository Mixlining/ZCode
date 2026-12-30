#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import process from "node:process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveNativeSearchReleasePlan } from "../../../scripts/native-search-tools-config.mjs";
import { runCommand } from "../../../scripts/spawn-command.mjs";
import { getTargetPlatform } from "./target-platform.mjs";
import { isRealComputerUseProducerInstalled } from "./computer-use-producer.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, "..");
// 修复原因：这里原来在 win32 上硬编码 `pnpm.cmd`，只有 npm 安装的 pnpm 才提供该文件；
// mise 等非 npm 布局只用 `pnpm` 暴露入口（GitHub windows runner 上即如此），于是子进程
// 启动就报 "'pnpm.cmd' is not recognized"。统一用裸命令名，由 scripts/spawn-command.mjs
// 交给 cmd.exe 按 PATHEXT 解析（npm 布局解析到 pnpm.cmd，mise 布局解析到 pnpm.exe）。
const pnpmCommand = "pnpm";
const target = getTargetPlatform();
const nativeSearchReleasePlan = resolveNativeSearchReleasePlan({
  platform: target.os,
  arch: target.arch,
});
// Windows Chrome 导入入口未启用，默认构建继续编译 helper 会增加 CI 时间和发布签名面。
// 保留显式开关，后续恢复入口时仍可复用既有原生实现和供应链校验。
const shouldPrepareWindowsBrowserImportHelper =
  target.os === "win32" && process.env.ZCODE_ENABLE_WINDOWS_BROWSER_IMPORT === "1";
// Windows Computer Use Helper 由真实 producer 提供；开源占位包没有 Helper runtime，跳过准备。
const shouldPrepareWindowsCuaHelper =
  target.os === "win32" && isRealComputerUseProducerInstalled({ desktopPackageRoot: desktopRoot });
// CUA 权限浮窗的吸附数据源。仅 macOS；缺 swiftc 时脚本内部自行降级为跳过（浮窗 fail-open
// 到屏幕底部，仍可用），所以无条件挂在 darwin 上不会让构建变脆。
const shouldPrepareMacosWindowBounds = target.os === "darwin";

// Windows 安装包默认一并构建并内置 linux-x64 / linux-arm64 远程服务资产（离线使用，不依赖官方 CDN）；
// 本地开发或 CI 排障时可显式设置 ZCODE_SKIP_REMOTE_ASSETS=1 跳过；
// CI 由 Ubuntu job 预构建并通过 artifact 注入时设置 ZCODE_REMOTE_ASSETS_PREBUILT=1，避免在 Windows 重复打包。
const skipRemoteAssets = process.env.ZCODE_SKIP_REMOTE_ASSETS === "1";
const usePrebuiltRemoteAssets = process.env.ZCODE_REMOTE_ASSETS_PREBUILT === "1";
const shouldPrepareRemoteAssets = !skipRemoteAssets && !usePrebuiltRemoteAssets;
const REQUIRED_REMOTE_ASSET_FILES = [
  "source-server-release.json",
  "zcode-server-linux-x64.tar.gz",
  "zcode-server-linux-arm64.tar.gz",
];

function assertPrebuiltRemoteAssetsPresent() {
  const { version } = JSON.parse(readFileSync(resolve(desktopRoot, "../../package.json"), "utf8"));
  const releaseDir = resolve(desktopRoot, "mock-cdn", "releases", version);
  const missing = REQUIRED_REMOTE_ASSET_FILES.filter(
    (fileName) => !existsSync(resolve(releaseDir, fileName)),
  );
  if (missing.length > 0) {
    throw new Error(
      `[prepare-runtime-assets] ZCODE_REMOTE_ASSETS_PREBUILT=1 but missing files (${missing.join(", ")}) in ${releaseDir}`,
    );
  }
  console.log(`[prepare-runtime-assets] reuse prebuilt remote assets in ${releaseDir}`);
}

if (!skipRemoteAssets && usePrebuiltRemoteAssets) {
  assertPrebuiltRemoteAssetsPresent();
}

// 本机桌面包不再内置 glm 原生二进制（prepare:glm），改为内置 agent 的 JS bundle（prepare:agent-bundle），
// 运行时由 app 的 Electron Node runtime 执行。远端资产复用同一轮构建好的 zcode.cjs 与插件 dist。
const localRuntimeScripts = [
  "prepare:agent-bundle",
  ...(shouldPrepareRemoteAssets ? ["prepare:remote-assets"] : []),
  ...(target.os === "win32" ? ["prepare:windows-runtime-host"] : []),
  ...(shouldPrepareWindowsCuaHelper ? ["prepare:windows-cua-helper"] : []),
  ...(nativeSearchReleasePlan.enabled ? ["prepare:native-search"] : []),
  ...(shouldPrepareWindowsBrowserImportHelper ? ["prepare:browser-import-helper"] : []),
  // 预装工具的 Windows 入口都由这个 shim 提供；缺失时入口无法写入。
  ...(target.os === "win32" ? ["prepare:preinstalled-entry-shim"] : []),
  ...(shouldPrepareMacosWindowBounds ? ["prepare:macos-window-bounds"] : []),
];

function runTimedPnpmScript(scriptName) {
  const startMs = Date.now();
  console.log(`[ci][timer] prepare-runtime-assets:${scriptName} start`);
  try {
    runCommand(pnpmCommand, [scriptName], {
      cwd: desktopRoot,
      env: process.env,
    });
  } finally {
    console.log(
      `[ci][timer] prepare-runtime-assets:${scriptName} end duration_ms=${Date.now() - startMs}`,
    );
  }
}

for (const scriptName of localRuntimeScripts) {
  runTimedPnpmScript(scriptName);
}
