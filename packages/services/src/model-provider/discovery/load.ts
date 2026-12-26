import { MODEL_INTERNAL_HEADER_NAMES } from "@zcode/shared";
import {
  discoveryFieldsSchema,
  discoveryModelId,
  type RemoteModel,
  type DiscoveryFields,
  type ProviderApiType,
  type ProviderConfigObject,
} from "@zcode/provider";

export type LoadCatalog = (
  config: ProviderConfigObject,
  fetchImpl: typeof fetch,
) => Promise<RemoteModel[]>;

type Data = Record<string, unknown>;
function object(value: unknown): Data {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Data)
    : {};
}
function strings(value: unknown): string[] | undefined {
  return Array.isArray(value) &&
    value.length &&
    value.every((v) => typeof v === "string" && v.trim())
    ? value
    : undefined;
}
function bool(...values: unknown[]): boolean | undefined {
  return values.find((value): value is boolean => typeof value === "boolean");
}
function tokens(...values: unknown[]): number | undefined {
  return values.find((v): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0);
}

function levels(model: Data, caps: Data): string[] | undefined {
  const effort = object(caps.effort);
  const options = ["low", "medium", "high", "xhigh", "max"].filter(
    (key) => object(effort[key]).supported === true,
  );
  const thinking = object(caps.thinking);
  if (options.length) {
    if (object(object(thinking.types).disabled).supported === true) options.unshift("disabled");
    return options;
  }
  const declared =
    strings(model.reasoning_efforts) ??
    strings(model.supported_reasoning_efforts) ??
    strings(model.reasoning_levels) ??
    strings(model.reasoningLevels) ??
    strings(model.thinkingLevels) ??
    strings(object(caps.reasoning).levels);
  if (declared) return [...new Set(declared.map((v) => v.trim()))];
  // 支持思考的布尔值没有档位语义，不能据此生成 low/medium/high。
  if (bool(model.thinking, thinking.supported, caps.thinking, model.supports_reasoning) === false)
    return ["disabled"];
  return undefined;
}

function parseModel(value: unknown, apiType: ProviderApiType): RemoteModel {
  const model = object(value);
  const raw = apiType.startsWith("google-") ? model.name : model.id;
  if (typeof raw !== "string") throw new Error("Invalid model id");
  const modelId = discoveryModelId(apiType, raw.trim());
  if (!modelId || modelId.length > 1024 || /[\p{Cc}]/u.test(modelId))
    throw new Error("Invalid model id");
  const caps = object(model.capabilities);
  const architecture = object(model.architecture);
  const inputs = strings(architecture.input_modalities) ?? strings(model.input_modalities);
  const outputs = strings(architecture.output_modalities) ?? strings(model.output_modalities);
  const methods = strings(model.supportedGenerationMethods);
  const top = object(model.top_provider);
  const fields: DiscoveryFields = {
    contextWindow: tokens(
      model.context_length,
      model.context_window,
      model.max_context_length,
      model.contextWindow,
      model.max_input_tokens,
      model.inputTokenLimit,
      top.context_length,
    ),
    maxOutputTokens: tokens(
      model.max_output_tokens,
      model.max_completion_tokens,
      model.max_tokens,
      model.maxOutputTokens,
      model.outputTokenLimit,
      top.max_completion_tokens,
    ),
    reasoningLevels: levels(model, caps),
    supportsImage: bool(
      object(caps.image_input).supported,
      model.supports_vision,
      model.supportsImage,
      caps.vision,
      inputs?.includes("image"),
    ),
    supportsVideo: bool(
      object(caps.video_input).supported,
      model.supportsVideo,
      inputs?.includes("video"),
    ),
    supportsPdf: bool(object(caps.pdf_input).supported, model.supportsPdf, inputs?.includes("pdf")),
    supportsJsonSchemaOutput: bool(
      object(caps.structured_outputs).supported,
      model.supports_json_schema,
      model.supportsJsonSchemaOutput,
    ),
    supportsNativeWebSearch: bool(
      object(object(caps.server_tools).web_search).supported,
      model.supports_native_web_search,
      model.supportsNativeWebSearch,
    ),
    supportsMidConversationSystem: bool(
      model.supports_mid_conversation_system,
      model.supportsMidConversationSystem,
    ),
  };
  const nonChat = Boolean(
    (outputs && !outputs.includes("text")) ||
    (methods &&
      !methods.some((m) => /generateContent|interactions/i.test(m)) &&
      methods.some((m) => /embedContent|predict|generateImages/i.test(m))) ||
    /(?:^|\/)(?:text-embedding|embedding|embed-|rerank|whisper|tts-|dall-e|gpt-(?:image|audio|realtime)|imagen[-.]|veo[-.]|sora[-.]|omni-moderation|text-moderation|gemini-embedding)|-(?:tts|transcribe|image-generation|realtime-preview|audio-preview)(?:-|$)/i.test(
      modelId,
    ),
  );
  return {
    modelId,
    nonChat,
    fields: discoveryFieldsSchema.parse(
      Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
    ),
  };
}

function hasBusinessError(page: Data): boolean {
  // 兼容网关可能用 HTTP 200 和空数组包装鉴权失败。错误信封不能作为下架依据。
  if (page.error || page.success === false || page.ok === false) return true;
  for (const code of [page.error_code, page.errorCode, page.providerCode]) {
    if (code != null && code !== false && !/^0*$/.test(String(code).trim())) return true;
  }
  // 通用 code 也可能承载 HTTP 成功码。
  return page.code != null && !/^(?:0*|200|ok|success)$/i.test(String(page.code).trim());
}

export const loadCatalog: LoadCatalog = async ({ api, access }, fetchImpl) => {
  if (access?.type !== "api-key" || !access.apiKey?.trim() || !api?.type || !api.baseUrl)
    throw new Error("Invalid connection");
  const url = new URL(api.baseUrl);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw new Error("Invalid URL");
  const google = api.type.startsWith("google-");
  const anthropic = api.type === "anthropic-messages";
  const key = access.apiKey.trim();
  const headers = new Headers({ Accept: "application/json" });
  let path = url.pathname.replace(/\/+$/u, "");
  if (anthropic) {
    if (!/\/v1$/i.test(path)) path += "/v1";
    headers.set("anthropic-version", "2023-06-01");
    headers.set("x-api-key", key);
    headers.set("authorization", "Bearer " + key);
  } else if (google) {
    // SDK 仅在没有显式 baseURL 时使用默认版本，网关根地址也必须原样保留。
    headers.set("x-goog-api-key", key);
  } else {
    if (!path && url.hostname === "api.openai.com") path = "/v1";
    headers.set("authorization", "Bearer " + key);
  }
  url.pathname = path + "/models";
  for (const [name, value] of Object.entries(api.headers ?? {})) headers.set(name, value);
  for (const name of MODEL_INTERNAL_HEADER_NAMES) headers.delete(name);
  const result = new Map<string, RemoteModel>();
  const cursors = new Set<string>();
  let total: number | undefined;
  const signal = AbortSignal.timeout(30000);
  for (;;) {
    const response = await fetchImpl(url.href, { headers, signal, redirect: "error" });
    if (!response.ok || response.status === 206) {
      await response.body?.cancel();
      throw new Error("HTTP " + response.status);
    }
    const page = object(await response.json());
    const entries = google ? page.models : page.data;
    if (!Array.isArray(entries) || hasBusinessError(page) || page.incomplete || page.truncated)
      throw new Error("Incomplete catalog");
    // 总数可能仅出现在首页或响应头。跨页重复模型不能抵消缺失项。
    for (const value of [
      page.total,
      page.total_count,
      page.totalCount,
      response.headers.get("x-total-count"),
    ]) {
      if (value == null) continue;
      const count = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
      if (
        typeof count !== "number" ||
        !Number.isSafeInteger(count) ||
        count < 0 ||
        (total !== undefined && count !== total)
      )
        throw new Error("Invalid catalog size");
      total = count;
    }
    for (const value of entries) {
      const row = parseModel(value, api.type);
      result.set(row.modelId, row);
    }
    // 只接受游标，不跟随远端返回的下一页 URL，避免转发鉴权头。
    const hasMore = page.has_more ?? page.hasMore;
    const token = page.nextPageToken ?? page.next_page_token ?? page.next_cursor;
    if (
      (hasMore != null && typeof hasMore !== "boolean") ||
      (token != null && typeof token !== "string")
    )
      throw new Error("Invalid pagination");
    const cursor =
      token || (hasMore === true ? (page.last_id ?? object(entries.at(-1)).id) : undefined);
    if (
      !cursor &&
      !hasMore &&
      !page.next &&
      !page.next_page &&
      !object(page.links).next &&
      !/rel\s*=\s*"?next\b/i.test(response.headers.get("link") ?? "")
    ) {
      if (total !== undefined && total !== result.size) throw new Error("Incomplete catalog");
      break;
    }
    if (typeof cursor !== "string" || !cursor || cursors.has(cursor) || cursors.size >= 100)
      throw new Error("Invalid pagination");
    cursors.add(cursor);
    const param = google
      ? "pageToken"
      : anthropic
        ? "after_id"
        : page.next_cursor
          ? "cursor"
          : page.next_page_token
            ? "page_token"
            : "after";
    url.searchParams.set(param, cursor);
  }
  return [...result.values()];
};
