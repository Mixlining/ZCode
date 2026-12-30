import type { AppSettings } from "@zcode/shared";

/**
 * Host 启动静默重连批次的唯一门禁编排（合同 §8.2）：
 * - 本分支默认关闭启动自动重连：`remoteStartupAutoReconnectEnabled !== true`（含 `false` 与缺字段）
 *   跳过整个启动批次（连候选枚举都不执行），确保冷启动不探测、不重连历史主机；
 * - 只有用户在「设置 → 远程设备」显式开启 `true` 后，下次启动才会自动探测并重连；
 * - 该开关只作用于本入口，手动连接与断线 retrying/offline 恢复不读取此设置。
 * 从 host/index.ts 提取为纯编排函数以便单测门禁行为；运行时行为与提取前一致。
 */
export async function runStartupReconnectBatch<TCandidate, TResult>(deps: {
  getSettings: () => Promise<Pick<AppSettings, "remoteStartupAutoReconnectEnabled">>;
  listCandidates: () => Promise<TCandidate[]>;
  reconnect: (candidates: TCandidate[]) => Promise<TResult[]>;
}): Promise<TResult[]> {
  const settings = await deps.getSettings();
  if (settings.remoteStartupAutoReconnectEnabled !== true) return [];
  return await deps.reconnect(await deps.listCandidates());
}
