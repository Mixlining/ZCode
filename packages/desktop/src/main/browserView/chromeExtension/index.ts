import { ChromeExtensionBridgeServer } from "./chromeExtensionBridgeServer.js";
import { ChromeExtensionBrowserBackend } from "./chromeExtensionBrowserBackend.js";
import { chromeExtensionBridgeStatus } from "./chromeExtensionIpc.js";
import type {
  ChromeExtensionBrowserBridge,
  ChromeExtensionBrowserBridgeOptions,
} from "./contract.js";

export type {
  ChromeExtensionBridgeLogger,
  ChromeExtensionBrowserBridge,
  ChromeExtensionBrowserBridgeOptions,
  ChromeExtensionExecutionContext,
} from "./contract.js";
export {
  hasInstalledChromeExtension,
  registerChromeExtensionIpcHandlers,
  syncChromeExtensionDirectory,
} from "./chromeExtensionIpc.js";

export function createChromeExtensionBrowserBridge(
  options: ChromeExtensionBrowserBridgeOptions,
): ChromeExtensionBrowserBridge {
  const backend = new ChromeExtensionBrowserBackend({
    logger: options.logger,
    resizeScreenshotToCssPixels: options.resizeScreenshotToCssPixels,
  });
  const server = new ChromeExtensionBridgeServer({
    appName: options.appName,
    logger: options.logger,
    onConnection: (connection) => backend.attachConnection(connection),
  });
  let lifecycleQueue: Promise<unknown> = Promise.resolve();
  const runSerialized = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = lifecycleQueue.then(operation, operation);
    lifecycleQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
  return {
    start: async () => await runSerialized(async () => await server.start()),
    close: async () => {
      await runSerialized(async () => {
        backend.close();
        await server.close();
      });
    },
    descriptors: () => backend.descriptors(),
    onDescriptorsChanged: (listener) => backend.onDescriptorsChanged(listener),
    ownsBrowserId: (browserId) => ChromeExtensionBrowserBackend.isExtensionBrowserId(browserId),
    execute: async (context, command) => await backend.execute(context, command),
    status: () => chromeExtensionBridgeStatus(server.port !== undefined, backend.status()),
  };
}
