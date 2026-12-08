import { resolveBuiltinSystemPromptSection } from "@zcode/shared";
import { getGenUiOutputDirectory } from "@zcode/shared/node";
import type { AgentRuntimeInternal } from "../internal.js";

/**
 * 无论当前设置开关状态如何，只要宿主配置了 genUiOutputRoot 即按给定 [workspace, sessionId] 计算目录。
 * 供冷恢复或 Fork 沿用历史已宣布的 desktopContext 时对齐子会话目录。
 */
export function resolveSessionGenUiOutputDirectory(
  runtime: AgentRuntimeInternal,
  sessionId: string = runtime.sessionId,
  workspacePath: string = runtime.config.workspacePath ?? runtime.workspaceRoot,
): string | undefined {
  if (!runtime.config.genUiOutputRoot) return undefined;
  return getGenUiOutputDirectory(runtime.config.genUiOutputRoot, {
    workspacePath,
    workspaceIdentity: runtime.config.workspaceIdentity,
    sessionId,
  });
}

/**
 * 会话的 Gen UI 输出目录；fork 时传子会话 id，取子会话自己的目录。
 * fork 到另一个 cwd（受管 worktree）时再传子会话的 workspace 路径：worktree 子会话的 workspace 路径
 * 就是它的 cwd，目录按 [workspace, sessionId] 计算，必须与子会话 runtime 自己算出的一致。
 */
export function resolveGenUiOutputDirectory(
  runtime: AgentRuntimeInternal,
  sessionId: string = runtime.sessionId,
  workspacePath: string = runtime.config.workspacePath ?? runtime.workspaceRoot,
): string | undefined {
  const desktopContextEnabled =
    runtime.config.systemPromptSettings !== undefined
      ? resolveBuiltinSystemPromptSection(runtime.config.systemPromptSettings, "desktop_context")
          .enabled
      : runtime.config.presentationSurface === "zcode_desktop";
  if (!desktopContextEnabled || !runtime.config.genUiOutputRoot) return undefined;
  return resolveSessionGenUiOutputDirectory(runtime, sessionId, workspacePath);
}

export async function ensureGenUiOutputDirectory(runtime: AgentRuntimeInternal): Promise<void> {
  const path = resolveGenUiOutputDirectory(runtime);
  if (!path) return;
  if (!runtime.fileSystemPort) throw new Error("Gen UI output requires FileSystemPort");
  // 只有成功创建后才向模型声明可写目录；失败不能静默落到 Git 工作区。
  await runtime.fileSystemPort.createDirectory({ path, trace: runtime.rootTraceContext });
}
