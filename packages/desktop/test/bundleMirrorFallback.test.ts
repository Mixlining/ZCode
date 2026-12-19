import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

// 模拟未配置内网依赖源的构建环境（例如开源构建）：内网地址解析抛错。
vi.mock("../../../scripts/intranetDefaults.mjs", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  resolveIntranetDepsBaseUrl: () => {
    throw new Error("Configure ZCODE_DEPS_BASE_URL or INTRANET_MACHINE_HOST");
  },
}));

const {
  OFFICIAL_ELECTRON_BUILDER_BINARIES_MIRROR,
  createDesktopBundleBuildSteps,
  resolveElectronBuilderBinariesMirror,
} = await import("../scripts/bundle.mjs");
const { createOfficialPluginRuntimeBuildWaves, resolveBundledNpmCacheDir } =
  await import("../scripts/prepare-agent-node-bundle.mjs");

describe("未配置内网依赖源时的 electron-builder binaries 镜像", () => {
  it("回退到官方 release 下载地址，打包不因内网地址缺失而失败", () => {
    expect(resolveElectronBuilderBinariesMirror({})).toBe(
      OFFICIAL_ELECTRON_BUILDER_BINARIES_MIRROR,
    );
  });

  it("显式配置的镜像仍然优先", () => {
    expect(
      resolveElectronBuilderBinariesMirror({
        ELECTRON_BUILDER_BINARIES_MIRROR: "https://example.test/electron-builder-binaries/",
      }),
    ).toBe("https://example.test/electron-builder-binaries/");
  });
});

describe("desktop bundle 构建去重与波次规划", () => {
  it("bundle 构建步骤只准备一次运行时资产，并尊重 skipPrepare / skipBuild", () => {
    expect(createDesktopBundleBuildSteps({ skipPrepare: false, skipBuild: false })).toEqual([
      ["prepare:runtime-assets"],
      ["run", "build:no-runtime-assets"],
    ]);
    expect(createDesktopBundleBuildSteps({ skipPrepare: true, skipBuild: false })).toEqual([
      ["run", "build:no-runtime-assets"],
    ]);
    expect(createDesktopBundleBuildSteps({ skipPrepare: false, skipBuild: true })).toEqual([
      ["prepare:runtime-assets"],
    ]);
    expect(createDesktopBundleBuildSteps({ skipPrepare: true, skipBuild: true })).toEqual([]);
  });

  it("官方插件 runtime 按依赖分两波次构建，且无重复包名", () => {
    const waves = createOfficialPluginRuntimeBuildWaves();
    expect(waves).toHaveLength(2);
    const wave1Names = waves[0].map((plugin) => plugin.packageName);
    const wave2Names = waves[1].map((plugin) => plugin.packageName);
    expect(wave1Names).toContain("@zcode/node-repl-host");
    expect(wave1Names).not.toContain("@zcode/browser-use-plugin");
    expect(wave2Names).toEqual(["@zcode/browser-use-plugin"]);
    const allNames = [...wave1Names, ...wave2Names];
    expect(new Set(allNames).size).toBe(allNames.length);
  });

  it("随包 npm 缓存目录支持环境变量覆盖并保留默认回退", () => {
    expect(
      resolveBundledNpmCacheDir({ ZCODE_BUNDLED_NPM_CACHE_DIR: "  C:/ci/.npm-cache/npm  " }),
    ).toBe("C:/ci/.npm-cache/npm");
    expect(resolveBundledNpmCacheDir({})).toBe(
      resolve(import.meta.dirname, "../../..", "node_modules", ".cache", "zcode-bundled-npm"),
    );
  });
});
