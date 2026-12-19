import { MODEL_INTERNAL_HEADER_NAMES } from "@zcode/shared";
import { isApiKeyAccess, type ProviderApiType } from "@zcode/provider";
import {
  getProviderFormLabel,
  type ProviderSettingsFormProvider,
} from "@/lib/providerSettingsFormTypes.js";

export interface ProviderDraftValues {
  nameValue: string;
  apiFormat: ProviderApiType;
  baseUrlValue: string;
  apiKeyValue: string;
  headerRows: ProviderHeaderRow[];
}

export interface ProviderHeaderRow {
  id: number;
  name: string;
  value: string;
}

export function providerHeaderRows(provider: ProviderSettingsFormProvider): ProviderHeaderRow[] {
  if (provider.config.access?.type !== "api-key") return [];
  return Object.entries(provider.personalConfig.api?.headers ?? {}).map(([name, value], id) => ({
    id,
    name,
    value,
  }));
}

export function providerHeaderError(rows: readonly ProviderHeaderRow[]) {
  const names = new Set<string>();
  for (const { id, name, value } of rows) {
    if (!name && !value) continue;
    // 代理路径使用 Node HTTP，浏览器 Headers 接受的部分控制字符仍会在发送时失败。
    if (!/^[!#$%&'*+.^_`|~A-Za-z0-9-]+$/.test(name))
      return { id, message: "settings.modelProvider.headerInvalidName" };
    const key = name.toLowerCase();
    if (MODEL_INTERNAL_HEADER_NAMES.includes(key))
      return { id, message: "settings.modelProvider.headerReserved" };
    if (names.has(key)) return { id, message: "settings.modelProvider.headerDuplicate" };
    if (!value.trim() || /[^\t\x20-\x7e\x80-\xff]/.test(value))
      return { id, message: "settings.modelProvider.headerInvalidValue" };
    names.add(key);
  }
  return null;
}

function normalizeConfiguredBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/+$/, "");
  if (!normalized) return "";

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return normalized;
    const marker = `${parsed.protocol}//${parsed.host}`;
    const duplicateIndex = normalized.indexOf(marker, marker.length);
    if (duplicateIndex < 0) return normalized;
    const firstUrl = normalized.slice(0, duplicateIndex).replace(/\/+$/, "");
    const secondUrl = normalized.slice(duplicateIndex).replace(/\/+$/, "");
    // 旧设置页曾把完整 Base URL 再作为 path 拼接；仅折叠两段完全相同的安全形态。
    return firstUrl === secondUrl ? firstUrl : normalized;
  } catch {
    return normalized;
  }
}

export function resolvePendingProviderDraftSave({
  provider,
  draft,
  readOnlyEndpoints,
  nameConfirmed = false,
}: {
  provider: ProviderSettingsFormProvider;
  draft: ProviderDraftValues;
  readOnlyEndpoints?: boolean;
  nameConfirmed?: boolean;
}): ProviderSettingsFormProvider | null {
  const label = draft.nameValue.trim();
  const baseURL = normalizeConfiguredBaseUrl(draft.baseUrlValue);
  // ID 和默认协议只用于空配置的表单展示，不是用户覆盖；脏检查与表单初始化必须同源。
  // 名称只在 Enter/失焦确认；连接的闲时保存、测试和卸载不能夹带未确认的名称。
  const labelChanged = nameConfirmed && label !== getProviderFormLabel(provider);
  const typeChanged =
    !readOnlyEndpoints && draft.apiFormat !== (provider.config.api?.type ?? "anthropic-messages");
  const urlChanged = !readOnlyEndpoints && baseURL !== (provider.config.api?.baseUrl ?? "");
  const keyChanged =
    isApiKeyAccess(provider.config.access) &&
    draft.apiKeyValue !== (provider.config.access.apiKey ?? "");
  // 只比较个人层，避免首次编辑地址时把继承的请求头固化。无效行保留在草稿里。
  const headers = Object.fromEntries(
    draft.headerRows.filter((row) => row.name).map(({ name, value }) => [name, value]),
  );
  const headersChanged =
    provider.config.access?.type === "api-key" &&
    !providerHeaderError(draft.headerRows) &&
    JSON.stringify(headers) !== JSON.stringify(provider.personalConfig.api?.headers ?? {});
  const apiChanged = typeChanged || urlChanged || headersChanged;
  if (!labelChanged && !apiChanged && !keyChanged) return null;

  const apiChanges = {
    ...(headersChanged ? { headers: Object.keys(headers).length ? headers : undefined } : {}),
    ...(typeChanged || (urlChanged && !provider.config.api?.type) ? { type: draft.apiFormat } : {}),
    ...(urlChanged ? { baseUrl: baseURL || undefined } : {}),
  };
  const api = apiChanged ? { ...provider.config.api, ...apiChanges } : provider.config.api;
  const access =
    keyChanged && isApiKeyAccess(provider.config.access)
      ? { ...provider.config.access, apiKey: draft.apiKeyValue }
      : provider.config.access;
  const config = {
    ...provider.config,
    access,
    api,
  };

  const personalConfig = {
    ...provider.personalConfig,
    ...(keyChanged && isApiKeyAccess(provider.config.access)
      ? {
          access: {
            ...provider.personalConfig.access,
            type: provider.config.access.type,
            apiKey: draft.apiKeyValue,
          },
        }
      : {}),
    ...(apiChanged ? { api: { ...provider.personalConfig.api, ...apiChanges } } : {}),
  };

  if (
    !labelChanged &&
    !headersChanged &&
    JSON.stringify(config) === JSON.stringify(provider.config)
  ) {
    return null;
  }
  return {
    ...provider,
    ...(labelChanged ? { providerName: label || null, providerNameUpdate: label || null } : {}),
    config,
    personalConfig,
  };
}
