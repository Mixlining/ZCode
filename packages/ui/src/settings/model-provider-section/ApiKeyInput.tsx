import { useState } from "react";
import { ChevronRight, EyeIcon, EyeOffIcon, Plus, Trash2 } from "lucide-react";
import { TID_MODEL_PROVIDER_API_KEY_INPUT } from "@zcode/shared/test-ids";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { TECHNICAL_INPUT_ATTRIBUTES } from "@/lib/technicalInputAttributes.js";
import { providerHeaderError, type ProviderHeaderRow } from "./ProviderDraftSave.js";

interface TechnicalInputEvents {
  onBlur: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onCompositionStart?: () => void;
  onCompositionEnd?: () => void;
}

export function ApiKeyInput({
  valueLabel,
  value,
  visible,
  readOnly,
  onChange,
  onBlur,
  onKeyDown,
  onCompositionStart,
  onCompositionEnd,
  onToggleVisibility,
}: TechnicalInputEvents & {
  valueLabel?: string;
  value: string;
  visible: boolean;
  readOnly?: boolean;
  onChange: (value: string) => void;
  onToggleVisibility: () => void;
}) {
  const { intl } = useZCodeIntl();

  return (
    <div className="relative">
      <Input
        {...TECHNICAL_INPUT_ATTRIBUTES}
        type={visible && !readOnly ? "text" : "password"}
        size="lg"
        data-testid={valueLabel ? undefined : TID_MODEL_PROVIDER_API_KEY_INPUT}
        aria-label={valueLabel ?? intl.formatMessage({ id: "settings.modelProvider.apiKey" })}
        // Bug 原因：固定高度的单行 input，Chromium 会把内部编辑节点的 line-height 重置为 normal
        // 并按它裁剪文字。Windows 125% 缩放下 YaHei UI 17.5px 的 descent 取整后放不下 "_"，
        // 明文 Key 的下划线看起来像空格。修复：只用最小高度，让输入框自身行高生效，外观仍是 36px。
        // 规格：docs/settings-model-provider-api-key-input.md
        className="pr-10 h-auto min-h-9"
        placeholder={
          valueLabel ??
          intl.formatMessage({
            id: "settings.modelProvider.apiKeyPlaceholder",
          })
        }
        value={value}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(event) => {
          if (!readOnly) {
            onChange(event.target.value);
          }
        }}
        onBlur={readOnly ? undefined : onBlur}
        onKeyDown={readOnly ? undefined : onKeyDown}
        onCompositionStart={readOnly ? undefined : onCompositionStart}
        onCompositionEnd={readOnly ? undefined : onCompositionEnd}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={readOnly}
        className="absolute top-1/2 right-1.5 -translate-y-1/2"
        aria-label={intl.formatMessage({
          id: visible ? "settings.modelProvider.hideValue" : "settings.modelProvider.showValue",
        })}
        onClick={onToggleVisibility}
      >
        {visible ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
      </Button>
    </div>
  );
}

export function ProviderHeadersEditor({
  rows,
  onChange,
  ...events
}: TechnicalInputEvents & {
  rows: ProviderHeaderRow[];
  onChange: (rows: ProviderHeaderRow[]) => void;
}) {
  const { intl } = useZCodeIntl();
  const [expanded, setExpanded] = useState(false);
  const error = providerHeaderError(rows);
  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={expanded}
        className="flex items-center gap-1 text-ui-base text-foreground-subtle hover:text-foreground"
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronRight className={expanded ? "size-3.5 rotate-90" : "size-3.5"} aria-hidden="true" />
        {intl.formatMessage({ id: "settings.modelProvider.headers" })}
        {rows.length > 0 ? <span>({rows.length})</span> : null}
      </button>
      {expanded ? (
        <>
          {rows.map((row) => (
            <ProviderHeaderFields
              key={row.id}
              row={row}
              {...events}
              onChange={(updated) =>
                onChange(rows.map((item) => (item.id === row.id ? updated : item)))
              }
              onRemove={() => onChange(rows.filter((item) => item.id !== row.id))}
              error={error?.id === row.id ? intl.formatMessage({ id: error.message }) : undefined}
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([...rows, { id: (rows.at(-1)?.id ?? -1) + 1, name: "", value: "" }])
            }
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {intl.formatMessage({ id: "settings.modelProvider.addHeader" })}
          </Button>
        </>
      ) : error ? (
        <p role="alert" className="text-ui-sm text-destructive">
          {intl.formatMessage({ id: error.message })}
        </p>
      ) : null}
    </div>
  );
}

function ProviderHeaderFields({
  row,
  onChange,
  onRemove,
  error,
  ...events
}: TechnicalInputEvents & {
  row: ProviderHeaderRow;
  onChange: (row: ProviderHeaderRow) => void;
  onRemove: () => void;
  error?: string;
}) {
  const { intl } = useZCodeIntl();
  const [visible, setVisible] = useState(false);
  const nameLabel = intl.formatMessage({ id: "settings.modelProvider.headerName" });
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
          <Input
            {...TECHNICAL_INPUT_ATTRIBUTES}
            {...events}
            size="lg"
            placeholder={nameLabel}
            aria-label={nameLabel}
            value={row.name}
            onChange={(event) => onChange({ ...row, name: event.target.value })}
          />
          <ApiKeyInput
            {...events}
            valueLabel={intl.formatMessage({ id: "settings.modelProvider.headerValue" })}
            value={row.value}
            visible={visible}
            onToggleVisibility={() => setVisible(!visible)}
            onChange={(value) => onChange({ ...row, value })}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={intl.formatMessage({ id: "common.delete" })}
          onClick={onRemove}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-ui-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
