import { useCallback, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import {
  SYSTEM_PROMPT_CONTENT_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_SECTIONS_MAX,
  estimateSystemPromptTokens,
  type CustomSystemPromptSection,
} from "@zcode/shared";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.js";
import { Input } from "@/components/ui/input.js";
import { Switch } from "@/components/ui/switch.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { SettingsFormActions } from "@/settings/SettingsFormActions.js";
import { SettingsFormTextarea } from "@/settings/SettingsFormTextarea.js";

export interface CustomPromptSectionListProps {
  sections: readonly CustomSystemPromptSection[];
  busy: boolean;
  onAdd: (input: { name: string; content: string }) => Promise<boolean>;
  onToggleEnabled: (id: string, enabled: boolean) => Promise<boolean>;
  onUpdate: (id: string, input: { name: string; content: string }) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function CustomPromptSectionList({
  sections,
  busy,
  onAdd,
  onToggleEnabled,
  onUpdate,
  onDelete,
}: CustomPromptSectionListProps) {
  const { intl } = useZCodeIntl();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newContent, setNewContent] = useState("");

  const reachedMax = sections.length >= SYSTEM_PROMPT_CUSTOM_SECTIONS_MAX;
  const trimmedName = newName.trim();
  const nameValid =
    trimmedName.length > 0 && trimmedName.length <= SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS;
  const contentValid =
    newContent.trim().length > 0 && newContent.length <= SYSTEM_PROMPT_CONTENT_MAX_CHARS;
  const canSubmitNew = !busy && !reachedMax && nameValid && contentValid;

  const handleOpenAdd = useCallback(() => {
    setNewName("");
    setNewContent("");
    setAdding(true);
  }, []);

  const handleCancelAdd = useCallback(() => {
    setNewName("");
    setNewContent("");
    setAdding(false);
  }, []);

  const handleSubmitNew = useCallback(async () => {
    if (!canSubmitNew) return;
    const saved = await onAdd({ name: trimmedName, content: newContent });
    if (saved) {
      setNewName("");
      setNewContent("");
      setAdding(false);
    }
  }, [canSubmitNew, newContent, onAdd, trimmedName]);

  return (
    <section className="space-y-3 pt-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-ui-base font-medium text-foreground">
              {intl.formatMessage({ id: "settings.systemPrompts.custom.title" })}
            </h3>
            <span className="rounded-md bg-tag px-1.5 py-0.5 text-ui-xs tabular-nums text-foreground-subtle">
              {sections.length}
            </span>
          </div>
          <p className="text-ui-sm text-foreground-subtle">
            {intl.formatMessage({ id: "settings.systemPrompts.custom.description" })}
          </p>
        </div>
        {!adding ? (
          <Button
            type="button"
            variant="outline"
            size="default"
            disabled={busy || reachedMax}
            onClick={handleOpenAdd}
          >
            <Plus className="size-3.5" />
            {intl.formatMessage({ id: "settings.systemPrompts.custom.addButton" })}
          </Button>
        ) : null}
      </div>

      {adding ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="space-y-1.5">
            <label
              htmlFor="system-prompt-custom-add-name"
              className="block text-ui-sm font-medium text-foreground"
            >
              {intl.formatMessage({ id: "settings.systemPrompts.custom.nameLabel" })}
            </label>
            <Input
              id="system-prompt-custom-add-name"
              size="lg"
              value={newName}
              maxLength={SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS}
              disabled={busy}
              placeholder={intl.formatMessage({
                id: "settings.systemPrompts.custom.namePlaceholder",
              })}
              onChange={(event) => setNewName(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="system-prompt-custom-add-content"
              className="block text-ui-sm font-medium text-foreground"
            >
              {intl.formatMessage({ id: "settings.systemPrompts.custom.contentLabel" })}
            </label>
            <SettingsFormTextarea
              id="system-prompt-custom-add-content"
              value={newContent}
              disabled={busy}
              spellCheck={false}
              className="min-h-36 w-full font-mono text-ui-sm leading-relaxed"
              placeholder={intl.formatMessage({
                id: "settings.systemPrompts.custom.contentPlaceholder",
              })}
              onChange={(event) => setNewContent(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                  event.preventDefault();
                  if (canSubmitNew) {
                    void handleSubmitNew();
                  }
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  handleCancelAdd();
                }
              }}
            />
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                {newContent.length > 0 && newContent.trim().length === 0 ? (
                  <p className="text-ui-sm text-destructive">
                    {intl.formatMessage({
                      id: "settings.systemPrompts.validation.emptyNotAllowed",
                    })}
                  </p>
                ) : null}
              </div>
              <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                {intl.formatMessage(
                  { id: "settings.systemPrompts.charAndTokenCount" },
                  {
                    chars: newContent.length,
                    tokens: estimateSystemPromptTokens(newContent),
                  },
                )}
              </span>
            </div>
          </div>

          <SettingsFormActions>
            <Button type="button" variant="ghost" disabled={busy} onClick={handleCancelAdd}>
              {intl.formatMessage({ id: "common.cancel" })}
            </Button>
            <Button type="button" disabled={!canSubmitNew} onClick={() => void handleSubmitNew()}>
              {intl.formatMessage({ id: "common.save" })}
            </Button>
          </SettingsFormActions>
        </div>
      ) : null}

      {sections.length === 0 && !adding ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-ui-sm text-foreground-subtle">
          {intl.formatMessage({ id: "settings.systemPrompts.custom.empty" })}
        </div>
      ) : null}

      {sections.length > 0 ? (
        <div className="space-y-3">
          {sections.map((section) => (
            <CustomPromptItemCard
              key={section.id}
              section={section}
              busy={busy}
              onToggleEnabled={onToggleEnabled}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function CustomPromptItemCard({
  section,
  busy,
  onToggleEnabled,
  onUpdate,
  onDelete,
}: {
  section: CustomSystemPromptSection;
  busy: boolean;
  onToggleEnabled: (id: string, enabled: boolean) => Promise<boolean>;
  onUpdate: (id: string, input: { name: string; content: string }) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const { intl } = useZCodeIntl();
  const confirm = useConfirmDialog();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(section.name);
  const [draftContent, setDraftContent] = useState(section.content);

  const trimmedName = draftName.trim();
  const contentBlank = draftContent.trim().length === 0;
  const contentTooLong = draftContent.length > SYSTEM_PROMPT_CONTENT_MAX_CHARS;
  const dirty = editing && (trimmedName !== section.name || draftContent !== section.content);
  const canSave =
    editing &&
    !busy &&
    dirty &&
    trimmedName.length > 0 &&
    trimmedName.length <= SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS &&
    !contentBlank &&
    !contentTooLong;

  const handleStartEdit = useCallback(() => {
    setDraftName(section.name);
    setDraftContent(section.content);
    setEditing(true);
  }, [section.content, section.name]);

  const handleCancelEdit = useCallback(() => {
    setDraftName(section.name);
    setDraftContent(section.content);
    setEditing(false);
  }, [section.content, section.name]);

  const handleSave = useCallback(async () => {
    if (!canSave) return;
    const saved = await onUpdate(section.id, { name: trimmedName, content: draftContent });
    if (saved) {
      setEditing(false);
    }
  }, [canSave, draftContent, onUpdate, section.id, trimmedName]);

  const handleDelete = useCallback(async () => {
    const confirmed = await confirm({
      title: intl.formatMessage({ id: "settings.systemPrompts.custom.deleteConfirmTitle" }),
      description: intl.formatMessage(
        { id: "settings.systemPrompts.custom.deleteConfirmDescription" },
        { name: section.name },
      ),
      confirmLabel: intl.formatMessage({ id: "common.delete" }),
      confirmVariant: "destructive",
    });
    if (!confirmed) return;
    await onDelete(section.id);
  }, [confirm, intl, onDelete, section.id, section.name]);

  const activeContent = editing ? draftContent : section.content;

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
                <span className="text-ui-base font-medium text-foreground">{section.name}</span>
                <span className="rounded-md bg-tag px-1.5 py-0.5 text-ui-xs text-foreground-subtle">
                  {intl.formatMessage({ id: "settings.systemPrompts.target.system" })}
                </span>
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-ui-xs font-medium",
                    section.enabled
                      ? "bg-accent text-foreground"
                      : "bg-surface text-foreground-subtlest",
                  )}
                >
                  {intl.formatMessage({
                    id: section.enabled
                      ? "settings.systemPrompts.badge.enabled"
                      : "settings.systemPrompts.badge.disabled",
                  })}
                </span>
              </div>
              <p className="mt-1 text-ui-sm text-foreground-subtle">
                {intl.formatMessage({ id: "settings.systemPrompts.custom.condition" })}
              </p>
            </div>
          </button>
        </CollapsibleTrigger>

        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          <Switch
            checked={section.enabled}
            disabled={busy}
            aria-label={intl.formatMessage(
              { id: "settings.systemPrompts.sectionToggleAria" },
              { name: section.name },
            )}
            onCheckedChange={(checked) => {
              void onToggleEnabled(section.id, checked);
            }}
          />
        </div>
      </div>

      <CollapsibleContent>
        <div className="space-y-3 border-t border-border px-4 py-3">
          {!editing ? (
            <div className="space-y-2">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-ui-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                {section.content}
              </pre>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                  {intl.formatMessage(
                    { id: "settings.systemPrompts.charAndTokenCount" },
                    {
                      chars: activeContent.length,
                      tokens: estimateSystemPromptTokens(activeContent),
                    },
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    className="text-destructive hover:text-destructive"
                    onClick={() => void handleDelete()}
                  >
                    <Trash2 className="size-3.5" />
                    {intl.formatMessage({ id: "common.delete" })}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={handleStartEdit}
                  >
                    {intl.formatMessage({ id: "settings.systemPrompts.customizeEdit" })}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={`system-prompt-custom-name-${section.id}`}
                  className="block text-ui-sm font-medium text-foreground"
                >
                  {intl.formatMessage({ id: "settings.systemPrompts.custom.nameLabel" })}
                </label>
                <Input
                  id={`system-prompt-custom-name-${section.id}`}
                  size="lg"
                  value={draftName}
                  maxLength={SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS}
                  disabled={busy}
                  onChange={(event) => setDraftName(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`system-prompt-custom-content-${section.id}`}
                  className="block text-ui-sm font-medium text-foreground"
                >
                  {intl.formatMessage({ id: "settings.systemPrompts.custom.contentLabel" })}
                </label>
                <SettingsFormTextarea
                  id={`system-prompt-custom-content-${section.id}`}
                  value={draftContent}
                  disabled={busy}
                  spellCheck={false}
                  className="min-h-40 w-full font-mono text-ui-sm leading-relaxed"
                  onChange={(event) => setDraftContent(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                      event.preventDefault();
                      if (canSave) {
                        void handleSave();
                      }
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      handleCancelEdit();
                    }
                  }}
                />
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    {contentBlank ? (
                      <p className="text-ui-sm text-destructive">
                        {intl.formatMessage({
                          id: "settings.systemPrompts.validation.emptyNotAllowed",
                        })}
                      </p>
                    ) : contentTooLong ? (
                      <p className="text-ui-sm text-destructive">
                        {intl.formatMessage(
                          { id: "settings.systemPrompts.validation.tooLong" },
                          { max: SYSTEM_PROMPT_CONTENT_MAX_CHARS },
                        )}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-ui-xs tabular-nums text-foreground-subtlest">
                    {intl.formatMessage(
                      { id: "settings.systemPrompts.charAndTokenCount" },
                      {
                        chars: activeContent.length,
                        tokens: estimateSystemPromptTokens(activeContent),
                      },
                    )}
                  </span>
                </div>
              </div>

              <SettingsFormActions>
                <Button type="button" variant="ghost" disabled={busy} onClick={handleCancelEdit}>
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
