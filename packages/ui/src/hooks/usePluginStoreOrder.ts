import { useCallback, useEffect, useRef, useState } from "react";
import { REMOTE_ROLLOUT_DISABLED, type PluginStoreOrder } from "@zcode/shared";
import { useServices } from "@/hooks/useServices.js";
import { logger } from "@/logger.js";

const noopRefresh = async () => {};
const DISABLED_PLUGIN_STORE_ORDER = {
  order: null as PluginStoreOrder | null,
  refresh: noopRefresh,
};

/** 只持有当前页面投影；请求合并与 TTL 统一归 Host 配置服务管理。 */
export const usePluginStoreOrder: typeof useEnabledPluginStoreOrder = REMOTE_ROLLOUT_DISABLED
  ? () => DISABLED_PLUGIN_STORE_ORDER
  : useEnabledPluginStoreOrder;

function useEnabledPluginStoreOrder(enabled = true) {
  const { clientConfigService: service } = useServices();
  const [snapshot, setSnapshot] = useState<{
    service: typeof service;
    order: PluginStoreOrder | null;
  }>();
  const generation = useRef(0);
  const refresh = useCallback(
    async (forceRefresh = false) => {
      const current = ++generation.current;
      try {
        const { pluginStoreOrder: order } = await service.getSnapshot({ forceRefresh });
        if (generation.current === current) setSnapshot({ service, order });
      } catch {
        if (generation.current === current) {
          logger.warn("[PluginStoreOrder] 配置读取失败，保留当前排序");
        }
      }
    },
    [service],
  );

  useEffect(() => {
    if (enabled) void refresh();
    return () => {
      generation.current += 1;
    };
  }, [enabled, refresh]);

  return { order: snapshot?.service === service ? snapshot.order : null, refresh };
}
