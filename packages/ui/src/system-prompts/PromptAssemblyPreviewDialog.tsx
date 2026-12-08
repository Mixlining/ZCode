import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { buildSystemPromptAssemblyPreview, type SystemPromptSettings } from "@zcode/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { SettingsSegmentedTabs } from "@/settings/SettingsSegmentedTabs.js";

type PreviewPresentation = "blocks" | "merged";

export function PromptAssemblyPreviewDialog({
  open,
  onOpenChange,
  settings,
  memoryEnabled,
  totalTokensReminderEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: SystemPromptSettings;
  memoryEnabled: boolean;
  totalTokensReminderEnabled: boolean;
}) {
  const { intl } = useZCodeIntl();
  const [midConversationSystem, setMidConversationSystem] = useState(true);
  const [hasGenUiOutputDirectory, setHasGenUiOutputDirectory] = useState(true);
  const [presentation, setPresentation] = useState<PreviewPresentation>("blocks");

  const preview = useMemo(
    () =>
      buildSystemPromptAssemblyPreview(settings, {
        midConversationSystem,
        hasGenUiOutputDirectory,
        memoryEnabled,
        totalTokensReminderEnabled,
        includeSkillGuidance: true,
      }),
    [
      hasGenUiOutputDirectory,
      memoryEnabled,
      midConversationSystem,
      settings,
      totalTokensReminderEnabled,
    ],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle>
            {intl.formatMessage({ id: "settings.systemPrompts.previewDialog.title" })}
          </DialogTitle>
          <DialogDescription>
            {intl.formatMessage({ id: "settings.systemPrompts.previewDialog.description" })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
          <div className="flex flex-wrap items-center gap-2">
            <SettingsSegmentedTabs
              items={[
                {
                  value: "blocks" as const,
                  label: intl.formatMessage({ id: "settings.systemPrompts.previewDialog.byBlock" }),
                },
                {
                  value: "merged" as const,
                  label: intl.formatMessage({
                    id: "settings.systemPrompts.previewDialog.mergedView",
                  }),
                },
              ]}
              value={presentation}
              onValueChange={setPresentation}
            />
            <SettingsSegmentedTabs
              items={[
                {
                  value: "mcs" as const,
                  label: intl.formatMessage({ id: "settings.systemPrompts.exampleToggle.mcsOn" }),
                },
                {
                  value: "reminder" as const,
                  label: intl.formatMessage({ id: "settings.systemPrompts.exampleToggle.mcsOff" }),
                },
              ]}
              value={midConversationSystem ? "mcs" : "reminder"}
              onValueChange={(value) => setMidConversationSystem(value === "mcs")}
            />
            <SettingsSegmentedTabs
              items={[
                {
                  value: "on" as const,
                  label: intl.formatMessage({ id: "settings.systemPrompts.exampleToggle.genUiOn" }),
                },
                {
                  value: "off" as const,
                  label: intl.formatMessage({
                    id: "settings.systemPrompts.exampleToggle.genUiOff",
                  }),
                },
              ]}
              value={hasGenUiOutputDirectory ? "on" : "off"}
              onValueChange={(value) => setHasGenUiOutputDirectory(value === "on")}
            />
          </div>

          <span className="text-ui-xs tabular-nums text-foreground-subtle">
            {intl.formatMessage(
              { id: "settings.systemPrompts.previewDialog.totalStats" },
              { chars: preview.totalChars, tokens: preview.totalTokens },
            )}
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-auto pr-1">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-ui-base font-medium text-foreground">
                {intl.formatMessage({ id: "settings.systemPrompts.previewDialog.systemHeading" })}
              </h4>
              <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                {intl.formatMessage(
                  { id: "settings.systemPrompts.charAndTokenCount" },
                  { chars: preview.systemChars, tokens: preview.systemTokens },
                )}
              </span>
            </div>

            {preview.systemMessageBlocks.length === 0 ? (
              <div className="flex items-start gap-2 rounded-xl bg-warning-surface px-3 py-2.5 text-ui-sm text-warning-surface-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  {intl.formatMessage({ id: "settings.systemPrompts.allDisabledWarning" })}
                </span>
              </div>
            ) : presentation === "merged" ? (
              <pre className="rounded-xl border border-border bg-surface p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                {preview.mergedSystemPrompt}
              </pre>
            ) : (
              <div className="space-y-3">
                {preview.systemMessageBlocks.map((block, index) => (
                  <div
                    key={block.id}
                    className="overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-ui-xs font-medium text-foreground">
                          {`system[${index}]`}
                        </span>
                        <span className="text-ui-xs text-foreground-subtle">
                          {block.sectionNames.join(" · ")}
                        </span>
                      </div>
                      <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                        {intl.formatMessage(
                          { id: "settings.systemPrompts.charAndTokenCount" },
                          { chars: block.chars, tokens: block.tokens },
                        )}
                      </span>
                    </div>
                    <pre className="p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                      {block.content}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-ui-base font-medium text-foreground">
                {intl.formatMessage({
                  id: "settings.systemPrompts.previewDialog.desktopContextHeading",
                })}
              </h4>
              <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                {intl.formatMessage(
                  { id: "settings.systemPrompts.charAndTokenCount" },
                  { chars: preview.desktopContextChars, tokens: preview.desktopContextTokens },
                )}
              </span>
            </div>
            {preview.desktopContextContent ? (
              <pre className="rounded-xl border border-border bg-surface p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                {preview.desktopContextContent}
              </pre>
            ) : (
              <div className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-ui-sm text-foreground-subtle">
                {intl.formatMessage({
                  id: "settings.systemPrompts.previewDialog.desktopContextDisabled",
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
