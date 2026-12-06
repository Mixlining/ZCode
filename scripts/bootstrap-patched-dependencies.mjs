import { access, readFile, rm } from "node:fs/promises";
import { join } from "node:path";

export function resolvePatchedDependencyPackageName(key) {
  const value = key.trim();
  const match = value.startsWith("@")
    ? value.match(/^(@[^/]+\/[^@]+)@/u)
    : value.match(/^([^@]+)@/u);
  if (!match?.[1]) {
    throw new Error(`Invalid patched dependency key: ${key}`);
  }
  return match[1];
}

async function pathExists(path) {
  return await access(path).then(
    () => true,
    () => false,
  );
}

function parsePatchedDependencyKeysFromWorkspaceYaml(content) {
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  const keys = [];
  let inBlock = false;
  let childIndent = -1;

  for (const line of lines) {
    if (!inBlock) {
      const headerMatch = line.match(/^patchedDependencies\s*:\s*(.*)$/u);
      if (!headerMatch) continue;
      const inlineValue = headerMatch[1].replace(/(?:^|\s+)#.*$/u, "").trim();
      if (inlineValue === "{}") return [];
      inBlock = true;
      continue;
    }

    if (line.trim() === "" || /^\s*#/u.test(line)) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) break;

    if (childIndent === -1) {
      childIndent = indent;
    } else if (indent !== childIndent) {
      continue;
    }

    const entryMatch = line.match(/^\s*(?:"([^"]+)"|'([^']+)'|([^\s:#][^:]*?))\s*:/u);
    const key = (entryMatch?.[1] ?? entryMatch?.[2] ?? entryMatch?.[3])?.trim();
    if (key) keys.push(key);
  }

  return keys;
}

export async function clearHoistedPatchedDependencyTargets({
  rootDir,
  workspaceYamlPath = join(rootDir, "pnpm-workspace.yaml"),
  packageJsonPath,
}) {
  const patchedKeys = [];
  if (workspaceYamlPath && (await pathExists(workspaceYamlPath))) {
    const workspaceYaml = await readFile(workspaceYamlPath, "utf8");
    patchedKeys.push(...parsePatchedDependencyKeysFromWorkspaceYaml(workspaceYaml));
  }
  if (packageJsonPath && (await pathExists(packageJsonPath))) {
    const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8"));
    patchedKeys.push(...Object.keys(packageJson.pnpm?.patchedDependencies ?? {}));
  }
  const packageNames = [...new Set(patchedKeys.map(resolvePatchedDependencyPackageName))];
  const removed = [];
  for (const packageName of packageNames) {
    const target = join(rootDir, "node_modules", ...packageName.split("/"));
    if (!(await pathExists(target))) continue;
    // Bug 原因：pnpm 10 + node-linker=hoisted 会把 patch 直接应用到目标目录；下一次
    // install 再对已 patch 内容应用同一 diff 并稳定失败；同时 pnpm 11 将 patchedDependencies
    // 迁入 pnpm-workspace.yaml，仅读 package.json 会导致清理静默失效。bootstrap 会在安装前运行，
    // 尚无 node_modules，因此用纯 Node 解析 YAML（保留 package.json 兜底）并清理可重建目录。
    await rm(target, { recursive: true, force: true });
    removed.push(packageName);
  }
  return removed;
}
