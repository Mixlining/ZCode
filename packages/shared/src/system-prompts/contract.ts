/**
 * system-prompts-shared 对外契约：桌面端系统提示词自定义的 schema、默认段定义与纯渲染工具。
 */
export {
  BUILTIN_SYSTEM_PROMPT_DEFINITIONS,
  IDENTITY_DELIVERY_NOTICE_MCS,
  IDENTITY_DELIVERY_NOTICE_REMINDER,
  SYSTEM_PROMPT_CONTENT_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_SECTIONS_MAX,
  type BuiltinSystemPromptSectionDefinition,
  type BuiltinSystemPromptSectionId,
  type SystemPromptInjectionTarget,
  type SystemPromptPlaceholderName,
  type SystemPromptPrerequisiteSetting,
} from "./defaults.js";

export {
  systemPromptSettingsSchema,
  type CustomSystemPromptSection,
  type SystemPromptSettings,
} from "./schema.js";

export {
  buildSystemPromptAssemblyPreview,
  estimateSystemPromptTokens,
  hasAnyBuiltinCustomizationOrToggleOverride,
  hasAnyEnabledSystemRolePrompt,
  normalizeSystemPromptSettings,
  renderBuiltinSectionPreview,
  renderDesktopContextTemplate,
  renderIdentityTemplate,
  renderMemoryTemplate,
  resetBuiltinSystemPromptSettings,
  resolveBuiltinSystemPromptSection,
  type ResolvedBuiltinSystemPromptSection,
  type SystemPromptAssemblyPreview,
  type SystemPromptAssemblyPreviewOptions,
  type SystemPromptPreviewMessageBlock,
} from "./render.js";
