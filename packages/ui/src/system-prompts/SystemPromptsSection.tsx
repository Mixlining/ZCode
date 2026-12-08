import { useCallback, useMemo, useState } from "react";
import { Eye, RotateCcw, TriangleAlert } from "lucide-react";
import {
  BUILTIN_SYSTEM_PROMPT_DEFINITIONS,
  hasAnyBuiltinCustomizationOrToggleOverride,
  hasAnyEnabledSystemRolePrompt,
  normalizeSystemPromptSettings,
  resetBuiltinSystemPromptSettings,
  resolveBuiltinSystemPromptSection,
  type BuiltinSystemPromptSectionId,
  type CustomSystemPromptSection,
  type SystemPromptSettings,
} from "@zcode/shared";
import { Button } from "@/components/ui/button.js";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import { BuiltinPromptCard } from "./BuiltinPromptCard.js";
import { CustomPromptSectionList } from "./CustomPromptSectionList.js";
import { PromptAssemblyPreviewDialog } from "./PromptAssemblyPreviewDialog.js";

export interface SystemPromptsSectionProps {
  /** 仅 Desktop 本地桌面端允许查看与编辑；Web 端渲染本地指引。 */
  isDesktop?: boolean;
  /** 本机设置里的系统提示词配置；缺省表示未自定义（全部按默认值运行）。 */
  settings: SystemPromptSettings | undefined;
  /** 基础设置是否已完成首次读取；未就绪前禁止提交写操作。 */
  settingsLoaded: boolean;
  /** 前置设置实时状态：用于提示依赖记忆开关的内置段实际不会注入。 */
  memoryEnabled: boolean;
  /** 前置设置实时状态：用于提示依赖 Token 预算提醒开关的内置段实际不会注入。 */
  totalTokensReminderEnabled: boolean;
  /** 通过本机 ISettingService 持久化完整 normalized 配置。 */
  onUpdateSettings: (next: SystemPromptSettings) => Promise<void>;
}

function createCustomSectionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 桌面端系统提示词设置页面：按实际组装顺序展示 10 个内置分段并支持新增自定义追加段。
 * 仅桌面本地端可编辑；Web 端直接早退展示本地指引。
 */
export function SystemPromptsSection(props: SystemPromptsSectionProps) {
  if (!props.isDesktop) {
    return <LocalOnlySystemPromptsHint />;
  }
  return <DesktopSystemPromptsEditor {...props} />;
}

function LocalOnlySystemPromptsHint() {
  const { intl } = useZCodeIntl();
  return (
    <p className="text-ui-base leading-6 text-foreground-subtle">
      {intl.formatMessage({ id: "settings.systemPrompts.localOnly" })}
    </p>
  );
}

function DesktopSystemPromptsEditor({
  settings,
  settingsLoaded,
  memoryEnabled,
  totalTokensReminderEnabled,
  onUpdateSettings,
}: SystemPromptsSectionProps) {
  const { intl } = useZCodeIntl();
  const confirm = useConfirmDialog();
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const normalized = useMemo(() => normalizeSystemPromptSettings(settings), [settings]);
  const busy = saving || !settingsLoaded;

  const persist = useCallback(
    async (next: SystemPromptSettings, successToastMessage?: string): Promise<boolean> => {
      setSaving(true);
      try {
        await onUpdateSettings(normalizeSystemPromptSettings(next));
        if (successToastMessage) {
          toast(successToastMessage);
        }
        return true;
      } catch (error) {
        logger.warn("[SystemPromptsSection] 保存系统提示词设置失败", {
          error: error instanceof Error ? error.message : String(error),
        });
        toast(intl.formatMessage({ id: "settings.systemPrompts.saveFailed" }));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [intl, onUpdateSettings],
  );

  const handleToggleBuiltin = useCallback(
    (id: BuiltinSystemPromptSectionId, enabled: boolean) => {
      const current = resolveBuiltinSystemPromptSection(normalized, id);
      const next: SystemPromptSettings = {
        ...normalized,
        sections: {
          ...normalized.sections,
          [id]: {
            enabled,
            ...(current.customContent !== undefined
              ? { customContent: current.customContent }
              : {}),
          },
        },
      };
      return persist(next);
    },
    [normalized, persist],
  );

  const handleSaveBuiltinContent = useCallback(
    (id: BuiltinSystemPromptSectionId, content: string) => {
      const current = resolveBuiltinSystemPromptSection(normalized, id);
      const next: SystemPromptSettings = {
        ...normalized,
        sections: {
          ...normalized.sections,
          [id]: {
            enabled: current.enabled,
            customContent: content,
          },
        },
      };
      return persist(next, intl.formatMessage({ id: "settings.systemPrompts.saved" }));
    },
    [intl, normalized, persist],
  );

  const handleResetBuiltinContent = useCallback(
    (id: BuiltinSystemPromptSectionId) => {
      const current = resolveBuiltinSystemPromptSection(normalized, id);
      // 单段恢复默认仅恢复文本内容，保留该段的启用/禁用开关状态。
      const next: SystemPromptSettings = {
        ...normalized,
        sections: {
          ...normalized.sections,
          [id]: {
            enabled: current.enabled,
          },
        },
      };
      return persist(next, intl.formatMessage({ id: "settings.systemPrompts.sectionReset" }));
    },
    [intl, normalized, persist],
  );

  const handleAddCustomSection = useCallback(
    (input: { name: string; content: string }) => {
      const entry: CustomSystemPromptSection = {
        id: createCustomSectionId(),
        name: input.name,
        content: input.content,
        enabled: true,
      };
      return persist(
        {
          ...normalized,
          customSections: [...(normalized.customSections ?? []), entry],
        },
        intl.formatMessage({ id: "settings.systemPrompts.custom.added" }),
      );
    },
    [intl, normalized, persist],
  );

  const handleToggleCustomSection = useCallback(
    (id: string, enabled: boolean) =>
      persist({
        ...normalized,
        customSections: (normalized.customSections ?? []).map((entry) =>
          entry.id === id ? { ...entry, enabled } : entry,
        ),
      }),
    [normalized, persist],
  );

  const handleUpdateCustomSection = useCallback(
    (id: string, input: { name: string; content: string }) =>
      persist(
        {
          ...normalized,
          customSections: (normalized.customSections ?? []).map((entry) =>
            entry.id === id ? { ...entry, name: input.name, content: input.content } : entry,
          ),
        },
        intl.formatMessage({ id: "settings.systemPrompts.saved" }),
      ),
    [intl, normalized, persist],
  );

  const handleDeleteCustomSection = useCallback(
    (id: string) =>
      persist(
        {
          ...normalized,
          customSections: (normalized.customSections ?? []).filter((entry) => entry.id !== id),
        },
        intl.formatMessage({ id: "settings.systemPrompts.custom.deleted" }),
      ),
    [intl, normalized, persist],
  );

  const canResetAllBuiltins = hasAnyBuiltinCustomizationOrToggleOverride(normalized);
  const allSystemPromptsDisabled = settingsLoaded && !hasAnyEnabledSystemRolePrompt(normalized);

  const handleResetAllBuiltins = useCallback(async () => {
    const confirmed = await confirm({
      title: intl.formatMessage({ id: "settings.systemPrompts.resetAllConfirmTitle" }),
      description: intl.formatMessage({ id: "settings.systemPrompts.resetAllConfirmDescription" }),
      confirmLabel: intl.formatMessage({ id: "settings.systemPrompts.resetAll" }),
      confirmVariant: "default",
    });
    if (!confirmed) return;
    await persist(
      resetBuiltinSystemPromptSettings(normalized),
      intl.formatMessage({ id: "settings.systemPrompts.resetAllSuccess" }),
    );
  }, [confirm, intl, normalized, persist]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5 rounded-xl border border-border bg-surface px-4 py-3 text-ui-sm leading-5 text-foreground-subtle">
        <p className="font-medium text-foreground">
          {intl.formatMessage({ id: "settings.systemPrompts.scopeNoticeTitle" })}
        </p>
        <p>{intl.formatMessage({ id: "settings.systemPrompts.scopeNoticeEffective" })}</p>
        <p>{intl.formatMessage({ id: "settings.systemPrompts.scopeNoticeExclusions" })}</p>
      </div>

      {allSystemPromptsDisabled ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-warning-surface px-4 py-3 text-ui-sm text-warning-surface-foreground"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{intl.formatMessage({ id: "settings.systemPrompts.allDisabledWarning" })}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-ui-sm text-foreground-subtle">
          {intl.formatMessage({ id: "settings.systemPrompts.orderDescription" })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={() => setPreviewOpen(true)}
          >
            <Eye className="size-3.5" />
            {intl.formatMessage({ id: "settings.systemPrompts.previewButton" })}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="default"
            disabled={busy || !canResetAllBuiltins}
            onClick={() => void handleResetAllBuiltins()}
          >
            <RotateCcw className="size-3.5" />
            {intl.formatMessage({ id: "settings.systemPrompts.resetAll" })}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {BUILTIN_SYSTEM_PROMPT_DEFINITIONS.map((definition) => {
          const resolved = resolveBuiltinSystemPromptSection(normalized, definition.id);
          const prerequisiteUnmet =
            (definition.prerequisiteSetting === "memoryEnabled" && !memoryEnabled) ||
            (definition.prerequisiteSetting === "totalTokensReminderEnabled" &&
              !totalTokensReminderEnabled);
          return (
            <BuiltinPromptCard
              key={definition.id}
              definition={definition}
              resolved={resolved}
              prerequisiteUnmet={prerequisiteUnmet}
              busy={busy}
              onToggleEnabled={(enabled) => handleToggleBuiltin(definition.id, enabled)}
              onSaveCustomContent={(content) => handleSaveBuiltinContent(definition.id, content)}
              onResetCustomContent={() => handleResetBuiltinContent(definition.id)}
            />
          );
        })}
      </div>

      <CustomPromptSectionList
        sections={normalized.customSections ?? []}
        busy={busy}
        onAdd={handleAddCustomSection}
        onToggleEnabled={handleToggleCustomSection}
        onUpdate={handleUpdateCustomSection}
        onDelete={handleDeleteCustomSection}
      />

      <PromptAssemblyPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        settings={normalized}
        memoryEnabled={memoryEnabled}
        totalTokensReminderEnabled={totalTokensReminderEnabled}
      />
    </div>
  );
}
