import type { ConfirmationField, ModelBadge } from "@zcode/provider";
import { ArrowDown } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { useZCodeIntl, type IntlInstance } from "@/i18n/IntlProvider.js";

const fieldLabels = {
  contextWindow: "settings.modelProvider.contextWindow",
  maxOutputTokens: "settings.modelProvider.discovery.output",
  reasoningLevels: "settings.modelProvider.discovery.reasoning",
  supportsImage: "model.capability.vision",
} as const;

type FieldValue = number | string | boolean | readonly string[] | undefined;
type ReviewProps = {
  pendingConfirmationList?: readonly ConfirmationField[];
  values: Partial<Record<ConfirmationField, FieldValue>>;
};

export function formatField(value: FieldValue, intl: IntlInstance, locale: string) {
  if (typeof value === "boolean")
    return intl.formatMessage({
      id: value ? "settings.resourceFilter.enabled" : "settings.resourceFilter.disabled",
    });
  if (typeof value === "number") return value.toLocaleString(locale);
  return (typeof value === "string" ? value : value?.join(" / ")) || "—";
}

function useReviewItems({ pendingConfirmationList, values }: ReviewProps) {
  const { intl, locale } = useZCodeIntl();
  const items =
    pendingConfirmationList?.map((field) => ({
      field,
      label: intl.formatMessage({ id: fieldLabels[field] }),
      text: formatField(values[field], intl, locale),
    })) ?? [];
  return { intl, items };
}

const warningStyle =
  "inline-flex max-w-full items-center rounded-full bg-warning-surface px-1.5 py-px text-ui-xs font-medium leading-normal text-warning-surface-foreground";

export function AutofillTag() {
  const { intl } = useZCodeIntl();
  return (
    <span className={warningStyle}>
      {intl.formatMessage({ id: "settings.modelProvider.discovery.autofill" })}
    </span>
  );
}

export function ModelDiscoveryBadges({
  badges,
  onReview,
  ...review
}: ReviewProps & { badges?: readonly ModelBadge[]; onReview?: () => void }) {
  const { intl, items } = useReviewItems(review);
  if (!items.length && !badges?.length) return null;
  const label =
    items.length > 2
      ? intl.formatMessage(
          { id: "settings.modelProvider.discovery.pendingCount" },
          { count: items.length },
        )
      : intl.formatMessage({ id: "settings.modelProvider.discovery.pending" }) +
        " · " +
        items.map(({ label }) => label).join(intl.formatMessage({ id: "common.listSeparator" }));
  const hint = intl.formatMessage({ id: "settings.modelProvider.discovery.hint" });
  const detail = items.map(({ label, text }) => label + " · " + text).join("\n");
  const ReviewTag = onReview ? "button" : "span";
  return (
    <>
      {badges?.map((badge) => {
        const name = intl.formatMessage({ id: `settings.modelProvider.discovery.${badge}` });
        const description = intl.formatMessage({
          id:
            badge === "systemPromptUpdate"
              ? "settings.modelProvider.discovery.systemPromptHint"
              : "settings.modelProvider.discovery.toolHint",
        });
        return (
          <ControlHintTooltip key={badge} title={name} description={description}>
            <span
              tabIndex={0}
              aria-label={description}
              className="inline-flex max-w-full items-center rounded-md border border-border bg-surface px-1.5 text-ui-sm text-foreground-subtle focus-visible:ring-2 focus-visible:ring-input-border-focused"
            >
              {name}
            </span>
          </ControlHintTooltip>
        );
      })}
      {items.length > 0 && (
        <ControlHintTooltip
          title={hint}
          description={detail}
          className="whitespace-pre-line [overflow-wrap:anywhere]"
        >
          <ReviewTag
            type={onReview ? "button" : undefined}
            tabIndex={0}
            className={cn(
              warningStyle,
              "focus-visible:ring-2 focus-visible:ring-input-border-focused",
              onReview && "cursor-pointer text-left hover:underline",
            )}
            onClick={onReview}
            aria-label={[label, hint, detail].join(" · ")}
          >
            {label}
          </ReviewTag>
        </ControlHintTooltip>
      )}
    </>
  );
}

export function ConfirmationSummary({
  onLocate,
  ...review
}: ReviewProps & { onLocate: (field: ConfirmationField) => void }) {
  const { intl, items } = useReviewItems(review);
  return (
    <div className="space-y-1 rounded-lg bg-warning-surface p-2 text-ui-sm text-warning-surface-foreground">
      <p className="px-1 font-medium">
        {intl.formatMessage({ id: "settings.modelProvider.discovery.hint" })}
      </p>
      {items.map(({ field, label, text }) => (
        <button
          key={field}
          type="button"
          onClick={() => onLocate(field)}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-input-border-focused"
        >
          <span className="max-w-[45%]">{label}</span>
          <span className="min-w-0 flex-1 text-right font-mono [overflow-wrap:anywhere]">
            {text}
          </span>
          <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
