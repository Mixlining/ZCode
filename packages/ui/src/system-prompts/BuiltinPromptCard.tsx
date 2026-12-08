import { useCallback, useState } from "react";
import { ChevronDown, ChevronRight, Info, RotateCcw, TriangleAlert } from "lucide-react";
import {
  SYSTEM_PROMPT_CONTENT_MAX_CHARS,
  estimateSystemPromptTokens,
  renderBuiltinSectionPreview,
  type BuiltinSystemPromptSectionDefinition,
  type ResolvedBuiltinSystemPromptSection,
} from "@zcode/shared";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { SettingsFormActions } from "@/settings/SettingsFormActions.js";
import { SettingsFormTextarea } from "@/settings/SettingsFormTextarea.js";
import { SettingsSegmentedTabs } from "@/settings/SettingsSegmentedTabs.js";

type SectionViewMode = "source" | "preview";

export interface BuiltinPromptCardProps {
  definition: BuiltinSystemPromptSectionDefinition;
  resolved: ResolvedBuiltinSystemPromptSection;
  prerequisiteUnmet: boolean;
  busy: boolean;
  onToggleEnabled: (enabled: boolean) => Promise<boolean>;
  onSaveCustomContent: (content: string) => Promise<boolean>;
  onResetCustomContent: () => Promise<boolean>;
}

export function BuiltinPromptCard({
  definition,
  resolved,
  prerequisiteUnmet,
  busy,
  onToggleEnabled,
  onSaveCustomContent,
  onResetCustomContent,
}: BuiltinPromptCardProps) {
  const { intl } = useZCodeIntl();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(resolved.template);
  const [viewMode, setViewMode] = useState<SectionViewMode>("source");
  const [exampleMcs, setExampleMcs] = useState(true);
  const [exampleGenUi, setExampleGenUi] = useState(true);

  const hasPlaceholders = definition.placeholders.length > 0;
  const activeText = editing ? draft : resolved.template;
  const trimmedBlank = activeText.trim().length === 0;
  const overLimit = activeText.length > SYSTEM_PROMPT_CONTENT_MAX_CHARS;
  const dirty = editing && draft !== resolved.template;
  const canSave = editing && !busy && !trimmedBlank && !overLimit && dirty;

  const sectionTitle = intl.formatMessage({
    id: `settings.systemPrompts.section.${definition.id}.title`,
  });
  const sectionCondition = intl.formatMessage({
    id: `settings.systemPrompts.section.${definition.id}.condition`,
  });
  const sectionDescription = intl.formatMessage({
    id: `settings.systemPrompts.section.${definition.id}.description`,
  });

  const startEditing = useCallback(() => {
    setDraft(resolved.template);
    setViewMode("source");
    setEditing(true);
  }, [resolved.template]);

  const cancelEditing = useCallback(() => {
    setDraft(resolved.template);
    setViewMode("source");
    setEditing(false);
  }, [resolved.template]);

  const handleSave = useCallback(async () => {
    if (!canSave) return;
    const saved = await onSaveCustomContent(draft);
    if (saved) {
      setEditing(false);
      setViewMode("source");
    }
  }, [canSave, draft, onSaveCustomContent]);

  const handleReset = useCallback(async () => {
    const resetOk = await onResetCustomContent();
    if (resetOk) {
      setDraft(definition.defaultTemplate);
      setEditing(false);
      setViewMode("source");
    }
  }, [definition.defaultTemplate, onResetCustomContent]);

  const renderedPreview = hasPlaceholders
    ? renderBuiltinSectionPreview(definition.id, activeText, {
        midConversationSystem: exampleMcs,
        hasGenUiOutputDirectory: exampleGenUi,
      })
    : activeText;

  const statusBadge = !resolved.enabled
    ? {
        label: intl.formatMessage({ id: "settings.systemPrompts.badge.disabled" }),
        className: "bg-surface text-foreground-subtlest",
      }
    : resolved.isCustomized
      ? {
          label: intl.formatMessage({ id: "settings.systemPrompts.badge.customized" }),
          className: "bg-accent text-foreground",
        }
      : {
          label: intl.formatMessage({ id: "settings.systemPrompts.badge.default" }),
          className: "bg-tag text-foreground-subtle",
        };

  const charCount = activeText.length;
  const tokenCount = estimateSystemPromptTokens(activeText);

  return (
    <Collapsible
      open={expanded}
      onOpenChange={setExpanded}
      className="rounded-xl border border-border bg-card"
    >
      <div className="flex items-start gap-3 px-4 py-3">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-start gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-input-border-focused"
            aria-expanded={expanded}
          >
            {expanded ? (
              <ChevronDown className="mt-0.5 size-4 shrink-0 text-foreground-subtle" />
            ) : (
              <ChevronRight className="mt-0.5 size-4 shrink-0 text-foreground-subtle" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-ui-base font-medium text-foreground">{sectionTitle}</span>
                <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-ui-xs text-foreground-subtlest">
                  {definition.name}
                </span>
                <span className="rounded-md bg-tag px-1.5 py-0.5 text-ui-xs text-foreground-subtle">
                  {intl.formatMessage({
                    id:
                      definition.target === "environment"
                        ? "settings.systemPrompts.target.environment"
                        : "settings.systemPrompts.target.system",
                  })}
                </span>
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-ui-xs font-medium",
                    statusBadge.className,
                  )}
                >
                  {statusBadge.label}
                </span>
              </div>
              <p className="mt-1 text-ui-sm text-foreground-subtle">{sectionCondition}</p>
              {prerequisiteUnmet && resolved.enabled ? (
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-warning-surface px-2 py-0.5 text-ui-xs text-warning-surface-foreground">
                  <TriangleAlert className="size-3 shrink-0" />
                  <span>
                    {intl.formatMessage({
                      id:
                        definition.prerequisiteSetting === "memoryEnabled"
                          ? "settings.systemPrompts.prerequisite.memoryDisabled"
                          : "settings.systemPrompts.prerequisite.totalTokensDisabled",
                    })}
                  </span>
                </div>
              ) : null}
            </div>
          </button>
        </CollapsibleTrigger>

        <div className="flex shrink-0 items-center pt-0.5">
          <Switch
            checked={resolved.enabled}
            disabled={busy}
            aria-label={intl.formatMessage(
              { id: "settings.systemPrompts.sectionToggleAria" },
              { name: sectionTitle },
            )}
            onCheckedChange={(checked) => {
              void onToggleEnabled(checked);
            }}
          />
        </div>
      </div>

      <CollapsibleContent>
        <div className="space-y-3 border-t border-border px-4 py-3">
          <p className="text-ui-sm leading-5 text-foreground-subtle">{sectionDescription}</p>

          {hasPlaceholders ? (
            <div className="space-y-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-ui-sm text-foreground-subtle">
              <div className="flex items-start gap-2 font-medium text-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-foreground-subtle" />
                <span>
                  {intl.formatMessage({ id: "settings.systemPrompts.placeholder.heading" })}
                </span>
              </div>
              <ul className="space-y-1 pl-5 text-ui-sm text-foreground-subtle">
                {definition.placeholders.map((placeholder) => (
                  <li key={placeholder} className="list-disc">
                    <code className="rounded-sm bg-markdown-inline-code px-1 py-0.5 font-mono text-ui-xs text-foreground">
                      {`{{${placeholder}}}`}
                    </code>{" "}
                    {intl.formatMessage({
                      id: `settings.systemPrompts.placeholder.${placeholder}`,
                    })}
                  </li>
                ))}
              </ul>
              <p className="text-ui-xs text-foreground-subtlest">
                {intl.formatMessage({ id: "settings.systemPrompts.placeholder.behaviorNote" })}
              </p>
            </div>
          ) : null}

          {hasPlaceholders ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SettingsSegmentedTabs
                items={[
                  {
                    value: "source" as const,
                    label: intl.formatMessage({
                      id: editing
                        ? "settings.systemPrompts.viewMode.editSource"
                        : "settings.systemPrompts.viewMode.source",
                    }),
                  },
                  {
                    value: "preview" as const,
                    label: intl.formatMessage({ id: "settings.systemPrompts.viewMode.example" }),
                  },
                ]}
                value={viewMode}
                onValueChange={setViewMode}
              />

              {viewMode === "preview" && definition.id === "identity" ? (
                <SettingsSegmentedTabs
                  items={[
                    {
                      value: "mcs" as const,
                      label: intl.formatMessage({
                        id: "settings.systemPrompts.exampleToggle.mcsOn",
                      }),
                    },
                    {
                      value: "reminder" as const,
                      label: intl.formatMessage({
                        id: "settings.systemPrompts.exampleToggle.mcsOff",
                      }),
                    },
                  ]}
                  value={exampleMcs ? "mcs" : "reminder"}
                  onValueChange={(value) => setExampleMcs(value === "mcs")}
                />
              ) : null}

              {viewMode === "preview" && definition.id === "desktop_context" ? (
                <SettingsSegmentedTabs
                  items={[
                    {
                      value: "on" as const,
                      label: intl.formatMessage({
                        id: "settings.systemPrompts.exampleToggle.genUiOn",
                      }),
                    },
                    {
                      value: "off" as const,
                      label: intl.formatMessage({
                        id: "settings.systemPrompts.exampleToggle.genUiOff",
                      }),
                    },
                  ]}
                  value={exampleGenUi ? "on" : "off"}
                  onValueChange={(value) => setExampleGenUi(value === "on")}
                />
              ) : null}
            </div>
          ) : null}

          {viewMode === "preview" && hasPlaceholders ? (
            <div className="space-y-2">
              {renderedPreview.trim().length > 0 ? (
                <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                  {renderedPreview}
                </pre>
              ) : (
                <div className="rounded-lg border border-dashed border-border bg-surface px-3 py-4 text-center text-ui-sm text-foreground-subtle">
                  {intl.formatMessage({ id: "settings.systemPrompts.previewEmptyAfterSubstitute" })}
                </div>
              )}
              {editing ? (
                <p className="text-ui-xs text-foreground-subtlest">
                  {intl.formatMessage({ id: "settings.systemPrompts.previewEditingHint" })}
                </p>
              ) : null}
            </div>
          ) : !editing ? (
            <div className="space-y-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                {resolved.template}
              </pre>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                  {intl.formatMessage(
                    { id: "settings.systemPrompts.charAndTokenCount" },
                    { chars: charCount, tokens: tokenCount },
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {resolved.isCustomized ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleReset()}
                    >
                      <RotateCcw className="size-3.5" />
                      {intl.formatMessage({ id: "settings.systemPrompts.restoreDefaultSection" })}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={startEditing}
                  >
                    {intl.formatMessage({ id: "settings.systemPrompts.customizeEdit" })}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <SettingsFormTextarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                    event.preventDefault();
                    if (canSave) {
                      void handleSave();
                    }
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    cancelEditing();
                  }
                }}
                spellCheck={false}
                disabled={busy}
                className="min-h-48 w-full font-mono text-ui-sm leading-relaxed"
                aria-label={intl.formatMessage(
                  { id: "settings.systemPrompts.editorAria" },
                  { name: sectionTitle },
                )}
              />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {trimmedBlank ? (
                    <p className="text-ui-sm text-destructive">
                      {intl.formatMessage({
                        id: "settings.systemPrompts.validation.emptyNotAllowed",
                      })}
                    </p>
                  ) : overLimit ? (
                    <p className="text-ui-sm text-destructive">
                      {intl.formatMessage(
                        { id: "settings.systemPrompts.validation.tooLong" },
                        { max: SYSTEM_PROMPT_CONTENT_MAX_CHARS },
                      )}
                    </p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "text-ui-xs tabular-nums",
                    overLimit ? "text-destructive" : "text-foreground-subtlest",
                  )}
                >
                  {intl.formatMessage(
                    { id: "settings.systemPrompts.charAndTokenCount" },
                    { chars: charCount, tokens: tokenCount },
                  )}
                </span>
              </div>
              <SettingsFormActions
                leadingAction={
                  dirty && !trimmedBlank && !overLimit ? (
                    <span className="text-ui-sm text-foreground-subtle">
                      {intl.formatMessage({ id: "settings.personalization.unsaved" })}
                    </span>
                  ) : null
                }
              >
                <Button type="button" variant="ghost" disabled={busy} onClick={cancelEditing}>
                  {intl.formatMessage({ id: "common.cancel" })}
                </Button>
                <Button type="button" disabled={!canSave} onClick={() => void handleSave()}>
                  {intl.formatMessage({ id: "common.save" })}
                </Button>
              </SettingsFormActions>
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
