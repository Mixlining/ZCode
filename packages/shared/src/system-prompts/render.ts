import {
  BUILTIN_SYSTEM_PROMPT_DEFINITIONS,
  BUILTIN_SYSTEM_PROMPT_DEFINITIONS_BY_ID,
  DEFAULT_MEMORY_ROOT_EXAMPLE,
  DESKTOP_INTERACTIVE_VIEWS_BLOCK,
  IDENTITY_DELIVERY_NOTICE_MCS,
  IDENTITY_DELIVERY_NOTICE_REMINDER,
  type BuiltinSystemPromptSectionId,
} from "./defaults.js";
import type {
  BuiltinSystemPromptSectionOverride,
  CustomSystemPromptSection,
  SystemPromptSettings,
} from "./schema.js";

const SYSTEM_PROMPT_TOKEN_CHAR_DIVISOR = 3;

export interface ResolvedBuiltinSystemPromptSection {
  readonly id: BuiltinSystemPromptSectionId;
  readonly enabled: boolean;
  readonly isCustomized: boolean;
  readonly customContent: string | undefined;
  readonly template: string;
}

export interface SystemPromptAssemblyPreviewOptions {
  readonly midConversationSystem: boolean;
  readonly hasGenUiOutputDirectory: boolean;
  readonly memoryEnabled: boolean;
  readonly totalTokensReminderEnabled: boolean;
  readonly includeSkillGuidance?: boolean;
  readonly memoryRootExample?: string;
}

export interface SystemPromptPreviewMessageBlock {
  readonly id: "cli_prefix" | "stable_body" | "dynamic_system";
  readonly content: string;
  readonly chars: number;
  readonly tokens: number;
  readonly sectionNames: readonly string[];
}

export interface SystemPromptAssemblyPreview {
  readonly systemMessageBlocks: readonly SystemPromptPreviewMessageBlock[];
  readonly mergedSystemPrompt: string;
  readonly systemChars: number;
  readonly systemTokens: number;
  readonly desktopContextContent: string | null;
  readonly desktopContextChars: number;
  readonly desktopContextTokens: number;
  readonly totalChars: number;
  readonly totalTokens: number;
}

export function estimateSystemPromptTokens(text: string): number {
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const otherChars = text.length - chineseChars;
  return Math.ceil((chineseChars * 2 + otherChars) / SYSTEM_PROMPT_TOKEN_CHAR_DIVISOR);
}

export function renderIdentityTemplate(template: string, midConversationSystem: boolean): string {
  const notice = midConversationSystem
    ? IDENTITY_DELIVERY_NOTICE_MCS
    : IDENTITY_DELIVERY_NOTICE_REMINDER;
  return template.replaceAll("{{deliveryNotice}}", notice);
}

export function renderMemoryTemplate(template: string, memoryRoot: string): string {
  return template.replaceAll("{{memoryRoot}}", memoryRoot);
}

export function renderDesktopContextTemplate(
  template: string,
  hasGenUiOutputDirectory: boolean,
): string {
  if (hasGenUiOutputDirectory) {
    return template.replaceAll("{{interactiveViews}}", DESKTOP_INTERACTIVE_VIEWS_BLOCK);
  }
  return template
    .replace(/\r?\n\r?\n[ \t]*\{\{interactiveViews\}\}[ \t]*\r?\n\r?\n/g, "\n\n")
    .replace(/^[ \t]*\{\{interactiveViews\}\}[ \t]*\r?\n\r?\n/g, "")
    .replace(/\r?\n\r?\n[ \t]*\{\{interactiveViews\}\}[ \t]*$/g, "")
    .replaceAll("{{interactiveViews}}", "");
}

export function renderBuiltinSectionPreview(
  id: BuiltinSystemPromptSectionId,
  template: string,
  options: Pick<
    SystemPromptAssemblyPreviewOptions,
    "midConversationSystem" | "hasGenUiOutputDirectory" | "memoryRootExample"
  >,
): string {
  if (id === "identity") {
    return renderIdentityTemplate(template, options.midConversationSystem);
  }
  if (id === "memory") {
    return renderMemoryTemplate(template, options.memoryRootExample ?? DEFAULT_MEMORY_ROOT_EXAMPLE);
  }
  if (id === "desktop_context") {
    return renderDesktopContextTemplate(template, options.hasGenUiOutputDirectory);
  }
  return template;
}

export function resolveBuiltinSystemPromptSection(
  settings: SystemPromptSettings | undefined,
  id: BuiltinSystemPromptSectionId,
): ResolvedBuiltinSystemPromptSection {
  const definition = BUILTIN_SYSTEM_PROMPT_DEFINITIONS_BY_ID[id];
  const override = settings?.sections?.[id];
  const enabled = override ? override.enabled : definition.defaultEnabled;
  const rawCustom = override?.customContent;
  const customContent =
    rawCustom !== undefined &&
    rawCustom.trim().length > 0 &&
    rawCustom !== definition.defaultTemplate
      ? rawCustom
      : undefined;
  return {
    id,
    enabled,
    isCustomized: customContent !== undefined,
    customContent,
    template: customContent ?? definition.defaultTemplate,
  };
}

export function normalizeSystemPromptSettings(
  settings: SystemPromptSettings | undefined,
): SystemPromptSettings {
  const sections: Partial<
    Record<BuiltinSystemPromptSectionId, BuiltinSystemPromptSectionOverride>
  > = {};
  for (const definition of BUILTIN_SYSTEM_PROMPT_DEFINITIONS) {
    const resolved = resolveBuiltinSystemPromptSection(settings, definition.id);
    if (resolved.enabled !== definition.defaultEnabled || resolved.customContent !== undefined) {
      sections[definition.id] = {
        enabled: resolved.enabled,
        ...(resolved.customContent !== undefined ? { customContent: resolved.customContent } : {}),
      };
    }
  }
  const customSections: CustomSystemPromptSection[] = (settings?.customSections ?? [])
    .filter((entry) => entry.name.trim().length > 0 && entry.content.trim().length > 0)
    .map((entry) => ({
      id: entry.id.trim(),
      name: entry.name.trim(),
      content: entry.content,
      enabled: entry.enabled,
    }));
  return { sections, customSections };
}

export function resetBuiltinSystemPromptSettings(
  settings: SystemPromptSettings | undefined,
): SystemPromptSettings {
  const normalized = normalizeSystemPromptSettings(settings);
  return {
    sections: {},
    customSections: normalized.customSections ?? [],
  };
}

export function hasAnyBuiltinCustomizationOrToggleOverride(
  settings: SystemPromptSettings | undefined,
): boolean {
  return BUILTIN_SYSTEM_PROMPT_DEFINITIONS.some((definition) => {
    const resolved = resolveBuiltinSystemPromptSection(settings, definition.id);
    return resolved.enabled !== definition.defaultEnabled || resolved.isCustomized;
  });
}

export function hasAnyEnabledSystemRolePrompt(settings: SystemPromptSettings | undefined): boolean {
  const anyBuiltinSystem = BUILTIN_SYSTEM_PROMPT_DEFINITIONS.some(
    (definition) =>
      definition.target === "system" &&
      resolveBuiltinSystemPromptSection(settings, definition.id).enabled,
  );
  if (anyBuiltinSystem) return true;
  return (settings?.customSections ?? []).some(
    (entry) => entry.enabled && entry.content.trim().length > 0,
  );
}

export function buildSystemPromptAssemblyPreview(
  settings: SystemPromptSettings | undefined,
  options: SystemPromptAssemblyPreviewOptions,
): SystemPromptAssemblyPreview {
  const systemMessageBlocks: SystemPromptPreviewMessageBlock[] = [];
  const cliPrefix = resolveBuiltinSystemPromptSection(settings, "cli_prefix");
  if (cliPrefix.enabled) {
    systemMessageBlocks.push({
      id: "cli_prefix",
      content: cliPrefix.template,
      chars: cliPrefix.template.length,
      tokens: estimateSystemPromptTokens(cliPrefix.template),
      sectionNames: ["CLI Prefix"],
    });
  }

  const identity = resolveBuiltinSystemPromptSection(settings, "identity");
  if (identity.enabled) {
    const body = renderIdentityTemplate(identity.template, options.midConversationSystem);
    const content = cliPrefix.enabled ? `\n${body}` : body;
    systemMessageBlocks.push({
      id: "stable_body",
      content,
      chars: content.length,
      tokens: estimateSystemPromptTokens(content),
      sectionNames: ["Agent Identity"],
    });
  }

  const dynamicParts: string[] = [];
  const dynamicNames: string[] = [];

  const pushDynamicBuiltin = (
    id: BuiltinSystemPromptSectionId,
    label: string,
    include: boolean,
  ) => {
    if (!include) return;
    const resolved = resolveBuiltinSystemPromptSection(settings, id);
    if (!resolved.enabled) return;
    const rendered = renderBuiltinSectionPreview(id, resolved.template, options);
    if (!rendered.trim()) return;
    dynamicParts.push(rendered);
    dynamicNames.push(label);
  };

  pushDynamicBuiltin("dynamic_behavior", "Dynamic Behavior", true);
  pushDynamicBuiltin(
    "session_guidance",
    "Session-specific guidance",
    options.includeSkillGuidance !== false,
  );
  pushDynamicBuiltin("memory", "Memory", options.memoryEnabled);
  pushDynamicBuiltin("context_management", "Context Management", true);
  pushDynamicBuiltin("finishing_work", "Finishing Work", true);
  pushDynamicBuiltin("memory_notes", "Memory Notes", options.memoryEnabled);
  pushDynamicBuiltin("total_tokens", "Total Tokens", options.totalTokensReminderEnabled);

  for (const customSection of settings?.customSections ?? []) {
    if (!customSection.enabled || customSection.content.trim().length === 0) continue;
    dynamicParts.push(customSection.content);
    dynamicNames.push(customSection.name);
  }

  if (dynamicParts.length > 0) {
    const joined = dynamicParts.join("\n\n");
    const content = systemMessageBlocks.length > 0 ? `\n\n${joined}` : joined;
    systemMessageBlocks.push({
      id: "dynamic_system",
      content,
      chars: content.length,
      tokens: estimateSystemPromptTokens(content),
      sectionNames: dynamicNames,
    });
  }

  const desktopContext = resolveBuiltinSystemPromptSection(settings, "desktop_context");
  const desktopRendered = desktopContext.enabled
    ? renderDesktopContextTemplate(desktopContext.template, options.hasGenUiOutputDirectory)
    : "";
  const desktopContextContent = desktopRendered.trim().length > 0 ? desktopRendered : null;

  const mergedSystemPrompt = systemMessageBlocks.map((block) => block.content).join("");
  const systemChars = mergedSystemPrompt.length;
  const systemTokens = systemMessageBlocks.reduce((sum, block) => sum + block.tokens, 0);
  const desktopContextChars = desktopContextContent?.length ?? 0;
  const desktopContextTokens = desktopContextContent
    ? estimateSystemPromptTokens(desktopContextContent)
    : 0;

  return {
    systemMessageBlocks,
    mergedSystemPrompt,
    systemChars,
    systemTokens,
    desktopContextContent,
    desktopContextChars,
    desktopContextTokens,
    totalChars: systemChars + desktopContextChars,
    totalTokens: systemTokens + desktopContextTokens,
  };
}
