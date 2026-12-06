import { dirname } from "node:path";
import {
  mainToPreinstalledToolsSchema,
  type MainToPreinstalledToolsMessage,
  type PreinstalledToolsToMainMessage,
} from "@zcode/shared/preinstalled-tools";
import {
  createSettingService,
  createHostApiNetworkTransport,
  createServiceLogger,
  setDataBaseDir,
} from "@zcode/services/node";
import { PreinstalledToolsCoordinator } from "@desktop/preinstalled-tools/coordinator.js";

declare const __ZCODE_PREINSTALL_TEST_BUILD__: boolean;

const parent = process.parentPort;
if (!parent) throw new Error("预装工具进程需要父进程通信端口");
// 仅 E2E 构建：模拟安装包损坏导致的初始化前退出（PT-30/31）；生产构建整段移除。
if (
  __ZCODE_PREINSTALL_TEST_BUILD__ &&
  process.env.ZCODE_E2E_PREINSTALLED_TOOLS_EXIT_BEFORE_INIT === "1"
)
  process.exit(1);
const post = (message: PreinstalledToolsToMainMessage) => parent.postMessage(message);
const log = createServiceLogger("preinstalled-tools", {
  sink: {
    log: (...args) =>
      post({
        type: "log",
        level: "info",
        message: args
          .map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg)))
          .join(" "),
      }),
    warn: (...args) =>
      post({
        type: "log",
        level: "warn",
        message: args
          .map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg)))
          .join(" "),
      }),
    error: (...args) =>
      post({
        type: "log",
        level: "error",
        message: args
          .map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg)))
          .join(" "),
      }),
  },
});
const IDLE_EXIT_DELAY_MS = 15_000;
let installation: PreinstalledToolsCoordinator | undefined;
let startup: Promise<void> | undefined;
let startupComplete = false;
let closing = false;
let idleExiting = false;
let activeMessageCount = 0;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function canIdleExit(): boolean {
  return !closing && startupComplete && activeMessageCount === 0 && !installation?.isBusy();
}

function clearIdleTimer(): void {
  if (!idleTimer) return;
  clearTimeout(idleTimer);
  idleTimer = undefined;
}

function refreshIdleTimer(): void {
  if (!canIdleExit()) {
    clearIdleTimer();
    return;
  }
  if (idleTimer) return;
  idleTimer = setTimeout(() => {
    void exitWhenIdle();
  }, IDLE_EXIT_DELAY_MS);
}

async function exitWhenIdle(): Promise<void> {
  idleTimer = undefined;
  if (!canIdleExit()) return;
  idleExiting = true;
  closing = true;
  log.info(undefined, "预装工具进程空闲超时，准备退出", {
    pid: process.pid,
    idleExitDelayMs: IDLE_EXIT_DELAY_MS,
  });
  // 先发 idle-exit 通知 Main 进入正常退场；退场窗口内迟到的请求直接静默忽略，由 Main 等退出后按需重放。
  post({ type: "idle-exit" });
  try {
    await installation?.dispose();
  } finally {
    process.exit(0);
  }
}

function trackMessage(task: () => Promise<void>): void {
  if (idleExiting) return;
  activeMessageCount += 1;
  clearIdleTimer();
  void task().finally(() => {
    activeMessageCount -= 1;
    refreshIdleTimer();
  });
}

async function initialize(
  message: Extract<MainToPreinstalledToolsMessage, { type: "initialize" }>,
): Promise<void> {
  setDataBaseDir(dirname(message.dataRoot));
  const settings = createSettingService();
  installation = new PreinstalledToolsCoordinator({
    dataRoot: message.dataRoot,
    release: message.release,
    tools: message.tools,
    appStartup: message.autoPrepare,
    windowsEntryShim: message.windowsEntryShim,
    readAutoInstall: async () => (await settings.get()).preinstalledToolsAutoInstall ?? true,
    persistAutoInstall: (enabled) => settings.update({ preinstalledToolsAutoInstall: enabled }),
    readAgentDisabled: async () => (await settings.get()).preinstalledToolsAgentDisabled ?? [],
    persistAgentDisabled: (toolIds) => settings.update({ preinstalledToolsAgentDisabled: toolIds }),
    // 常驻实例会缓存代理与 CA；每次准备重新装配，重试才能读取用户刚保存的设置。
    createNetwork: () =>
      createHostApiNetworkTransport(async () => {
        const current = await settings.get();
        return {
          httpProxy: current.httpProxy,
          noProxy: current.httpProxyNoProxy,
          caCertPath: current.httpProxyCaCertPath,
        };
      }),
    publish: (state) => post({ type: "state", state }),
    onActivityChange: refreshIdleTimer,
    log,
  });
  const readyToPrepare = await installation.initialize();
  post({ type: "initialized" });
  log.info(undefined, "初始化完成", {
    pid: process.pid,
    autoPrepare: message.autoPrepare,
    toolIds: message.tools?.map((tool) => tool.toolId) ?? null,
  });
  if (
    readyToPrepare &&
    !closing &&
    message.autoPrepare &&
    installation.snapshot().autoInstallEnabled
  )
    installation.prepareAll();
  startupComplete = true;
  refreshIdleTimer();
}

parent.on("message", (event: Electron.MessageEvent) => {
  const parsed = mainToPreinstalledToolsSchema.safeParse(event.data);
  if (!parsed.success) {
    log.warn(undefined, "拒绝无效预装进程消息");
    return;
  }
  const message = parsed.data;
  if (message.type === "initialize") {
    if (startup) return;
    startup = initialize(message);
    void startup.catch((error) => {
      log.error(undefined, "初始化失败", String(error));
      process.exit(1);
    });
  } else if (message.type === "get-state") {
    trackMessage(async () => {
      await startup?.catch(() => undefined);
      if (installation && !closing)
        post({ type: "state", requestId: message.requestId, state: installation.snapshot() });
    });
  } else if (message.type === "command") {
    trackMessage(async () => {
      try {
        await startup;
        if (!installation || closing) throw new Error("预装工具进程不可用");
        if (message.command.type === "set-auto-install")
          await installation.setAutoInstallEnabled(message.command.enabled);
        else if (message.command.type === "set-agent-enabled")
          await installation.setAgentEnabled(message.command.toolId, message.command.enabled);
        else if (message.command.type === "sync-entries")
          await installation.syncEntries(message.command.toolId);
        else if (message.command.type === "cancel")
          await installation.cancel(message.command.toolId);
        else if (message.command.type === "delete")
          await installation.delete(message.command.toolId);
        else
          void installation
            .prepare(message.command.toolId)
            .catch((error) => log.error(undefined, "准备收尾失败", String(error)));
        post({ type: "state", requestId: message.requestId, state: installation.snapshot() });
      } catch (error) {
        log.warn(undefined, "预装工具命令失败", {
          command: message.command.type,
          error: String(error),
        });
        post({ type: "command-error", requestId: message.requestId });
      }
    });
  } else if (message.type === "dispose") {
    if (idleExiting) return;
    closing = true;
    clearIdleTimer();
    void (async () => {
      try {
        await startup;
        await installation?.dispose();
      } finally {
        process.exit(0);
      }
    })();
  }
});
