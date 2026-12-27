import { z } from "zod";
import {
  ModelConfig,
  confirmationFieldSchema,
  confirmationListSchema,
  modelBadgesSchema,
  type ConfirmationField,
  type ModelBadge,
  type ModelConfirmation,
  parseModelConfig,
  type ModelConfigObject,
  type ProviderApiType,
} from "../config/index.js";

const modelId = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .regex(/^[^\p{Cc}]+$/u);
const limit = z.number().int().positive();
export const discoveryFieldsSchema = z.strictObject({
  contextWindow: limit.optional(),
  maxOutputTokens: limit.optional(),
  reasoningLevels: z
    .array(z.string().trim().min(1).max(64))
    .min(1)
    .max(32)
    .refine((values) => new Set(values).size === values.length)
    .optional(),
  supportsImage: z.boolean().optional(),
  supportsVideo: z.boolean().optional(),
  supportsPdf: z.boolean().optional(),
  supportsJsonSchemaOutput: z.boolean().optional(),
  supportsNativeWebSearch: z.boolean().optional(),
  supportsMidConversationSystem: z.boolean().optional(),
});
export type DiscoveryFields = z.infer<typeof discoveryFieldsSchema>;
export type DiscoveryField = keyof DiscoveryFields;

// Google 列表用资源名，Generate Content 同时接受短 ID。仅在目录匹配和新增时去掉该前缀。
export function discoveryModelId(type: ProviderApiType, id: string): string {
  return type.startsWith("google-") ? id.replace(/^models\/(?=[^/]*$)/, "") : id;
}

const entry = z.strictObject({ modelId, fields: discoveryFieldsSchema });
export type RemoteModel = z.infer<typeof entry> & { nonChat: boolean; badges?: ModelBadge[] };
export const discoveryActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("import"),
    models: z.array(entry),
    confirmed: z.array(
      z.strictObject({
        modelId,
        fields: confirmationListSchema.refine((items) => items.length > 0),
      }),
    ),
    modelBadges: modelBadgesSchema,
  }),
  entry.extend({
    kind: z.literal("update"),
    selected: z.array(discoveryFieldsSchema.keyof()).min(1),
  }),
  z.strictObject({ kind: z.literal("disable"), modelId }),
  z.strictObject({ kind: z.literal("delete"), modelId }),
]);
export type DiscoveryAction = z.infer<typeof discoveryActionSchema>;

export interface DiscoveryRow extends RemoteModel {
  existing: boolean;
  local: Pick<DiscoveryFields, ConfirmationField>;
  pendingConfirmationList?: readonly ConfirmationField[];
}
export interface DiscoveryReview {
  revision: number;
  rows: DiscoveryRow[];
  confirmed: ModelConfirmation[];
  badgeChanges: number;
  missing: { modelId: string; builtin: boolean; enabled: boolean }[];
  changed: {
    modelId: string;
    local: DiscoveryFields;
    remote: DiscoveryFields;
    keys: DiscoveryField[];
  }[];
}

export function localDiscoveryFields(fields: DiscoveryFields): ConfirmationField[] {
  return confirmationFieldSchema.options.filter((key) => fields[key] === undefined);
}

export function confirmationValues({
  properties,
  optionSpecs,
}: ModelConfigObject): DiscoveryRow["local"] {
  return {
    contextWindow: properties?.contextWindow ?? undefined,
    maxOutputTokens: optionSpecs?.maxOutputTokens?.max ?? undefined,
    reasoningLevels: optionSpecs?.reasoningLevel?.values?.slice(),
    supportsImage: properties?.inputFormat?.supportsImage ?? undefined,
  };
}

export function effectiveFields(config: ModelConfigObject): DiscoveryFields {
  const { properties } = config;
  const input = properties?.inputFormat;
  return {
    ...confirmationValues(config),
    supportsVideo: input?.supportsVideo ?? undefined,
    supportsPdf: input?.supportsPdf ?? undefined,
    supportsJsonSchemaOutput: properties?.supportsJsonSchemaOutput ?? undefined,
    supportsNativeWebSearch: properties?.supportsNativeWebSearch ?? undefined,
    supportsMidConversationSystem: properties?.supportsMidConversationSystem ?? undefined,
  };
}

export function discoveryDiff(local: DiscoveryFields, remote: DiscoveryFields): DiscoveryField[] {
  return (Object.keys(remote) as DiscoveryField[]).filter(
    (key) =>
      remote[key] !== undefined && JSON.stringify(local[key]) !== JSON.stringify(remote[key]),
  );
}

// 列表只提供数据。请求映射属于本地协议实现，不接受端点返回的表达式。
export function discoveryConfig(
  fields: DiscoveryFields,
  apiType: ProviderApiType,
  builtinMap?: string | null,
  personal?: ModelConfig,
  useRecommendedConfig = true,
): ModelConfig {
  const {
    maxOutputTokens,
    reasoningLevels,
    supportsImage,
    supportsVideo,
    supportsPdf,
    ...modelProperties
  } = fields;
  const inputFormat = {
    ...(supportsImage !== undefined && { supportsImage }),
    ...(supportsVideo !== undefined && { supportsVideo }),
    ...(supportsPdf !== undefined && { supportsPdf }),
  };
  const properties = {
    ...modelProperties,
    ...(Object.keys(inputFormat).length && { inputFormat }),
  };
  const patch = ModelConfig.fromData({
    ...(Object.keys(properties).length && { properties }),
    ...(maxOutputTokens !== undefined && {
      optionSpecs: { maxOutputTokens: { max: maxOutputTokens } },
    }),
  });
  const merged = personal?.overlay(patch) ?? patch;
  if (!reasoningLevels) return merged;

  // 稀疏 overlay 会保留旧 map。选中档位时整体替换这一项，智能模式才能撤销空覆盖并重新继承。
  const config = merged.toJSON();
  const map = levelMapping(
    apiType,
    reasoningLevels,
    builtinMap,
    config.optionSpecs?.reasoningLevel?.map,
    useRecommendedConfig,
  );
  return parseModelConfig({
    ...config,
    optionSpecs: {
      ...config.optionSpecs,
      reasoningLevel: { values: reasoningLevels, map },
    },
  });
}

const protocolMaps: Record<ProviderApiType, string> = {
  "openai-chat-completions":
    '{"reasoning_effort":reasoningLevel == "disabled" ? "none" : reasoningLevel == "enabled" ? "high" : reasoningLevel}',
  "openai-responses":
    '{"reasoning":{"effort":reasoningLevel == "disabled" ? "none" : reasoningLevel == "enabled" ? "high" : reasoningLevel}}',
  "anthropic-messages":
    'reasoningLevel == "disabled" ? {"thinking":{"type":"disabled"}} : {"thinking":{"type":"adaptive"},"output_config":{"effort":reasoningLevel == "enabled" ? "high" : reasoningLevel}}',
  "google-interactions":
    '{"generation_config":{"thinking_level":reasoningLevel,"thinking_summaries":"auto"}}',
  "google-generative-ai":
    '{"generationConfig":{"thinkingConfig":{"thinkingLevel":reasoningLevel}}}',
};

function levelMapping(
  type: ProviderApiType,
  levels: string[],
  builtin: string | null | undefined,
  personal: string | null | undefined,
  useRecommendedConfig: boolean,
) {
  const fallback = protocolMaps[type];
  const emptyMap = /^\s*\{\s*\}\s*$/;
  // 远端只决定档位。保留自定义表达式，禁用后重新开放时则不能沿用遮蔽内置映射的空对象。
  if (personal && !emptyMap.test(personal) && personal !== builtin && personal !== fallback)
    return personal;
  if (levels.length === 1 && levels[0] === "disabled") return "{}";
  if (!builtin || emptyMap.test(builtin)) return fallback;
  return useRecommendedConfig ? undefined : builtin;
}
