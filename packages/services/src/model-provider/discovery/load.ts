import { MODEL_INTERNAL_HEADER_NAMES } from "@zcode/shared";
import { createPageReader, type Cursor, type SdkModel } from "./sdk.js";
import {
  discoveryFieldsSchema,
  discoveryModelId,
  type RemoteModel,
  type DiscoveryFields,
  type ModelBadge,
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

const efforts = ["low", "medium", "high", "xhigh", "max"] as const;
const effortOrder = ["disabled", "none", "minimal", ...efforts];

function levels(model: Data & SdkModel): string[] | undefined {
  const caps = model.capabilities;
  const options = efforts.filter((key) => caps?.effort?.[key]?.supported === true);
  if (options.length)
    return caps?.thinking?.types?.disabled?.supported === true ? ["disabled", ...options] : options;
  const declared =
    strings(object(model.effort).supported_levels) ??
    strings(object(caps?.effort).supported_levels) ??
    strings(model.reasoning_efforts) ??
    strings(model.supported_reasoning_efforts) ??
    strings(model.reasoning_levels) ??
    strings(model.reasoningLevels) ??
    strings(model.thinkingLevels) ??
    strings(object(object(caps).reasoning).levels);
  if (declared) {
    const values = [...new Set(declared.map((v) => v.trim()))];
    // 新选择取末项作为最高档。只重排强度已知的集合，不猜测自定义档位的权重。
    return values.every((value) => effortOrder.includes(value))
      ? effortOrder.filter((value) => values.includes(value))
      : values;
  }
  // 支持思考的布尔值没有档位语义，不能据此生成 low/medium/high。
  if (
    bool(model.thinking, caps?.thinking?.supported, caps?.thinking, model.supports_reasoning) ===
    false
  )
    return ["disabled"];
  return undefined;
}

function parseModel(sdk: SdkModel, original: unknown, apiType: ProviderApiType): RemoteModel {
  // Google SDK 会筛去未声明字段。只用同一响应的原始行补足扩展数据，身份以 SDK 为准。
  const google = apiType.startsWith("google-");
  const model: Data & SdkModel = google ? { ...object(original), ...sdk } : sdk;
  const raw = google ? sdk.name : sdk.id;
  if (typeof raw !== "string") throw new Error("Invalid model id");
  const modelId = discoveryModelId(apiType, raw.trim());
  if (!modelId || modelId.length > 1024 || /[\p{Cc}]/u.test(modelId))
    throw new Error("Invalid model id");
  const caps = model.capabilities;
  const architecture = object(model.architecture);
  const inputs = strings(architecture.input_modalities) ?? strings(model.input_modalities);
  const outputs = strings(architecture.output_modalities) ?? strings(model.output_modalities);
  const methods = strings(model.supportedActions) ?? strings(model.supportedGenerationMethods);
  const top = object(model.top_provider);
  const fields: DiscoveryFields = {
    contextWindow: tokens(
      apiType === "anthropic-messages" ? sdk.max_input_tokens : undefined,
      google ? sdk.inputTokenLimit : undefined,
      model.context_length,
      model.context_window,
      model.max_context_length,
      model.contextWindow,
      model.max_input_tokens,
      model.inputTokenLimit,
      top.context_length,
    ),
    maxOutputTokens: tokens(
      apiType === "anthropic-messages" ? sdk.max_tokens : undefined,
      google ? sdk.outputTokenLimit : undefined,
      model.max_output_tokens,
      model.max_completion_tokens,
      model.max_tokens,
      model.maxOutputTokens,
      model.outputTokenLimit,
      top.max_completion_tokens,
    ),
    reasoningLevels: levels(model),
    supportsImage: bool(
      caps?.image_input?.supported,
      model.supports_vision,
      model.supportsImage,
      object(caps).vision,
      inputs?.includes("image"),
    ),
    supportsVideo: bool(
      object(object(caps).video_input).supported,
      model.supportsVideo,
      inputs?.includes("video"),
    ),
    supportsPdf: bool(caps?.pdf_input?.supported, model.supportsPdf, inputs?.includes("pdf")),
    supportsJsonSchemaOutput: bool(
      caps?.structured_outputs?.supported,
      model.supports_json_schema,
      model.supportsJsonSchemaOutput,
    ),
    supportsNativeWebSearch: bool(
      caps?.server_tools?.web_search?.supported,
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
  const badges: ModelBadge[] = [];
  if (apiType === "anthropic-messages") {
    const messages = object(object(model.api_capabilities).anthropic_messages);
    if (messages.system_prompt_update === "in-history") badges.push("systemPromptUpdate");
    if (messages.tool_update === "addition-only") badges.push("toolAddition");
  }
  return {
    modelId,
    nonChat,
    ...(badges.length && { badges }),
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
  const authHeaders = google
    ? ["x-goog-api-key"]
    : anthropic
      ? ["authorization", "anthropic-version", "x-api-key"]
      : ["authorization"];
  // Host 请求和响应体读取共用一次获取的时间预算，续页不重新计时。
  const signal = AbortSignal.timeout(30000);
  let envelope: Response | undefined;
  const readPage = await createPageReader(
    api.type,
    url,
    access.apiKey.trim(),
    async (input, init) => {
      const request = new Request(input, init);
      const target = new URL(request.url);
      if (target.origin !== url.origin || request.method !== "GET")
        throw new Error("Invalid catalog request");
      // SDK 会读取宿主环境中的自定义头。仅保留当前协议的鉴权和版本，再应用对话配置。
      const headers = new Headers({ Accept: "application/json" });
      for (const name of authHeaders) {
        const value = request.headers.get(name);
        if (!value) throw new Error("Missing SDK header");
        headers.set(name, value);
      }
      for (const [name, value] of Object.entries(api.headers ?? {})) headers.set(name, value);
      for (const name of MODEL_INTERNAL_HEADER_NAMES) headers.delete(name);
      // SDK 先拼路径再编码游标。保留端点已有的查询参数，包括重复参数。
      const params = new URLSearchParams(target.search);
      for (const [name, value] of url.searchParams)
        if (!params.has(name)) target.searchParams.append(name, value);
      envelope = await fetchImpl(target.href, { headers, signal, redirect: "error" });
      if (!envelope.ok) return envelope;
      // 缺失数组可能被分页器变成空页，必须保留同一响应核验。兼容网关漏写类型时 SDK 也应按 JSON 读取。
      return new Response(envelope.clone().body, {
        headers: { "Content-Type": "application/json" },
      });
    },
  );
  const result = new Map<string, RemoteModel>();
  const cursors = new Set<string>();
  let total: number | undefined;
  let next: Cursor | undefined;
  for (;;) {
    const models = await readPage(next).catch((error: unknown) => {
      if (envelope && !envelope.ok) throw new Error("HTTP " + envelope.status);
      throw error;
    });
    const response = envelope;
    if (!response) throw new Error("Missing catalog response");
    if (response.status === 206) {
      await response.body?.cancel();
      throw new Error("HTTP 206");
    }
    const page = object(await response.json());
    const entries = google ? page.models : page.data;
    if (
      !Array.isArray(entries) ||
      !Array.isArray(models) ||
      entries.length !== models.length ||
      hasBusinessError(page) ||
      page.incomplete ||
      page.truncated
    )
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
    for (const [index, model] of models.entries()) {
      const row = parseModel(model, entries[index], api.type);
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
    next = {
      value: cursor,
      openAIParam: page.next_cursor ? "cursor" : page.next_page_token ? "page_token" : "after",
    };
  }
  return [...result.values()];
};
