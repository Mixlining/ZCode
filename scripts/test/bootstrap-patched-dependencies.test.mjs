import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  clearHoistedPatchedDependencyTargets,
  resolvePatchedDependencyPackageName,
} from "../bootstrap-patched-dependencies.mjs";

test("解析 scoped 与普通 patched dependency key", () => {
  assert.equal(
    resolvePatchedDependencyPackageName("@arms/rum-electron@0.0.3"),
    "@arms/rum-electron",
  );
  assert.equal(resolvePatchedDependencyPackageName("vitest@4.1.7"), "vitest");
});

test("bootstrap install 前只清理 hoisted patched dependency 目标", async () => {
  const rootDir = await mkdtemp(join(tmpdir(), "zcode-bootstrap-patch-"));
  try {
    const packageJsonPath = join(rootDir, "package.json");
    await writeFile(
      packageJsonPath,
      JSON.stringify({
        pnpm: {
          patchedDependencies: {
            "@arms/rum-electron@0.0.3": "patches/arms.patch",
            "vitest@4.1.7": "patches/vitest.patch",
          },
        },
      }),
    );
    await mkdir(join(rootDir, "node_modules/@arms/rum-electron"), {
      recursive: true,
    });
    await mkdir(join(rootDir, "node_modules/vitest"), { recursive: true });
    await mkdir(join(rootDir, "node_modules/unrelated"), { recursive: true });

    const removed = await clearHoistedPatchedDependencyTargets({
      rootDir,
      packageJsonPath,
    });

    assert.deepEqual(removed.sort(), ["@arms/rum-electron", "vitest"]);
    await assert.rejects(access(join(rootDir, "node_modules/@arms/rum-electron")));
    await assert.rejects(access(join(rootDir, "node_modules/vitest")));
    await access(join(rootDir, "node_modules/unrelated"));
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test("bootstrap install 前从 pnpm-workspace.yaml 解析 patchedDependencies 并与 package.json 去重清理", async () => {
  const rootDir = await mkdtemp(join(tmpdir(), "zcode-bootstrap-workspace-patch-"));
  try {
    const workspaceYamlPath = join(rootDir, "pnpm-workspace.yaml");
    const packageJsonPath = join(rootDir, "package.json");
    await writeFile(
      workspaceYamlPath,
      [
        "nodeLinker: hoisted",
        "patchedDependencies: # pnpm 11 迁移后的主声明",
        '  "@ai-sdk/anthropic@3.0.146": patches/@ai-sdk__anthropic@3.0.146.patch',
        "  '@ai-sdk/openai-compatible@2.0.96': patches/@ai-sdk__openai-compatible@2.0.96.patch",
        "",
        "  # 注释行应跳过，且无引号 key 正常解析",
        "  vitest@4.1.7: patches/vitest@4.1.7.patch",
        "overrides:",
        '  "unrelated@1.0.0": 1.0.1',
      ].join("\n"),
    );
    await writeFile(
      packageJsonPath,
      JSON.stringify({
        pnpm: {
          patchedDependencies: {
            "vitest@4.1.7": "patches/vitest@4.1.7.patch",
            "@arms/rum-electron@0.0.3": "patches/arms.patch",
          },
        },
      }),
    );
    for (const dir of [
      "@ai-sdk/anthropic",
      "@ai-sdk/openai-compatible",
      "@arms/rum-electron",
      "vitest",
      "unrelated",
    ]) {
      await mkdir(join(rootDir, "node_modules", ...dir.split("/")), { recursive: true });
    }

    const removed = await clearHoistedPatchedDependencyTargets({
      rootDir,
      workspaceYamlPath,
      packageJsonPath,
    });

    assert.deepEqual(removed.sort(), [
      "@ai-sdk/anthropic",
      "@ai-sdk/openai-compatible",
      "@arms/rum-electron",
      "vitest",
    ]);
    await assert.rejects(access(join(rootDir, "node_modules/@ai-sdk/anthropic")));
    await assert.rejects(access(join(rootDir, "node_modules/@ai-sdk/openai-compatible")));
    await assert.rejects(access(join(rootDir, "node_modules/@arms/rum-electron")));
    await assert.rejects(access(join(rootDir, "node_modules/vitest")));
    await access(join(rootDir, "node_modules/unrelated"));
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test("patchedDependencies 为空对象 {} 时不误清理后续节点", async () => {
  const rootDir = await mkdtemp(join(tmpdir(), "zcode-bootstrap-empty-patch-"));
  try {
    await writeFile(
      join(rootDir, "pnpm-workspace.yaml"),
      ["patchedDependencies: {}", "overrides:", "  unrelated@1.0.0: 1.0.1"].join("\n"),
    );
    await mkdir(join(rootDir, "node_modules/unrelated"), { recursive: true });

    const removed = await clearHoistedPatchedDependencyTargets({ rootDir });

    assert.deepEqual(removed, []);
    await access(join(rootDir, "node_modules/unrelated"));
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
