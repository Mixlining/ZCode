import type { Model as OpenAIModel } from "openai/resources/models";
import type { ModelInfo } from "@anthropic-ai/sdk/resources/models";
import type { Model as GoogleModel } from "@google/genai";
import type { ProviderApiType } from "@zcode/provider";

// 只投影 SDK 的标准字段；兼容服务可以只提供身份，其余字段仍须按实际响应校验。
export type SdkModel = Partial<
  Pick<OpenAIModel, "id"> &
    Pick<ModelInfo, "capabilities" | "max_input_tokens" | "max_tokens"> &
    Pick<
      GoogleModel,
      "name" | "inputTokenLimit" | "outputTokenLimit" | "supportedActions" | "thinking"
    >
>;
export type Cursor = { value: string; openAIParam: "cursor" | "page_token" | "after" };

export async function createPageReader(
  type: ProviderApiType,
  endpoint: URL,
  apiKey: string,
  fetch: typeof globalThis.fetch,
): Promise<(cursor?: Cursor) => Promise<SdkModel[]>> {
  const path = endpoint.pathname.replace(/\/+$/u, "");
  const base = endpoint.origin + path;
  const options = { apiKey, fetch, maxRetries: 0, logLevel: "off" } as const;
  if (type === "anthropic-messages") {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({
      ...options,
      // SDK 自带 /v1，且新版默认协议和鉴权与现有 Messages 对话配置不同。
      baseURL: base.replace(/\/v1$/i, ""),
      defaultHeaders: { "anthropic-version": "2023-06-01", "x-api-key": apiKey },
      openTelemetry: false,
    });
    let page: Awaited<ReturnType<typeof client.models.list>>;
    return async (cursor) => {
      page =
        cursor && page.hasNextPage() && cursor.value === page.last_id
          ? await page.getNextPage()
          : await client.models.list(cursor ? { after_id: cursor.value } : undefined);
      return page.data;
    };
  }
  if (type.startsWith("google-")) {
    const { GoogleGenAI } = await import("@google/genai");
    const client = new GoogleGenAI({
      apiKey,
      enterprise: false,
      // 显式地址已经是对话 API 根路径，不能向自定义网关插入 SDK 的默认版本。
      httpOptions: { baseUrl: base, apiVersion: "", fetch },
    });
    let pager: Awaited<ReturnType<typeof client.models.list>>;
    return async (cursor) => {
      if (cursor && pager.hasNextPage()) return pager.nextPage();
      pager = await client.models.list({ config: { pageToken: cursor?.value } });
      return pager.page;
    };
  }
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({
    ...options,
    baseURL: !path && endpoint.hostname === "api.openai.com" ? base + "/v1" : base,
    // OPENAI_CUSTOM_HEADERS 会覆盖 SDK 的默认鉴权。当前对话的显式密钥必须优先。
    defaultHeaders: { authorization: "Bearer " + apiKey },
    organization: null,
    project: null,
    adminAPIKey: null,
  });
  // OpenAI 的列表未定义自动续页，兼容网关的游标仍交给 SDK 编码查询参数。
  return async (cursor) => {
    const query = cursor ? { [cursor.openAIParam]: cursor.value } : undefined;
    return (await client.models.list({ query })).data;
  };
}
