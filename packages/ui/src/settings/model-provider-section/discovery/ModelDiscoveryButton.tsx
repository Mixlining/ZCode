import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import type {
  DiscoveryAction,
  DiscoveryReview,
  DiscoveryField,
  DiscoveryFields,
  DiscoveryRow,
} from "@zcode/provider";
import { effectiveFields, localDiscoveryFields, type ModelConfigObject } from "@zcode/provider";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Input } from "@/components/ui/input.js";
import { Switch } from "@/components/ui/switch.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog.js";
import { ModelInputCapabilityBadge } from "@/components/ModelInputCapabilityBadge.js";
import { formatModelContextWindowLabel } from "@/lib/tokenNumberFormat.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

export interface DiscoveryActions {
  load(providerId: string): Promise<DiscoveryReview>;
  apply(providerId: string, revision: number, action: DiscoveryAction): Promise<number>;
}

export function PendingBadge({
  onClick,
  personalConfig,
}: {
  onClick?: () => void;
  personalConfig?: ModelConfigObject;
}) {
  const { intl } = useZCodeIntl();
  const label = intl.formatMessage({ id: "settings.modelProvider.discovery.pending" });
  const hint = intl.formatMessage({ id: "settings.modelProvider.discovery.hint" });
  const detail = personalConfig
    ? localDiscoveryFields(effectiveFields(personalConfig))
        .map((field) => intl.formatMessage({ id: labels[field] }))
        .join(intl.formatMessage({ id: "common.listSeparator" }))
    : undefined;
  const style =
    "inline-flex shrink-0 items-center rounded-full border border-transparent bg-warning-surface px-1.5 py-px text-ui-xs font-medium leading-normal text-warning-surface-foreground";
  return onClick ? (
    <ControlHintTooltip title={hint} description={detail}>
      <button
        type="button"
        className={
          style +
          " cursor-pointer hover:underline focus-visible:ring-2 focus-visible:ring-input-border-focused"
        }
        onClick={onClick}
        aria-label={[label, hint, detail].filter(Boolean).join(" · ")}
      >
        {label}
      </button>
    </ControlHintTooltip>
  ) : (
    <span className={style} title={hint}>
      {label}
    </span>
  );
}

type Advance = (action?: DiscoveryAction) => void;
type Step = { review: DiscoveryReview; index: number };

export function ModelDiscoveryButton({
  providerId,
  actions,
  prepare,
}: {
  providerId: string;
  actions: DiscoveryActions;
  prepare: () => Promise<void>;
}) {
  const { intl } = useZCodeIntl();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const title = intl.formatMessage({ id: "settings.modelProvider.discovery.fetch" });
  const load = async () => {
    const token = ++generation.current;
    setStep(undefined);
    setError("");
    try {
      await prepare();
      if (token !== generation.current) return;
      const review = await actions.load(providerId);
      if (token === generation.current) setStep({ review, index: -1 });
    } catch (cause) {
      if (token !== generation.current) return;
      const status =
        cause instanceof Error ? cause.message.match(/\bHTTP \d{3}\b/)?.[0] : undefined;
      setError(
        [intl.formatMessage({ id: "settings.modelProvider.discovery.failed" }), status]
          .filter(Boolean)
          .join(" · "),
      );
    }
  };
  function toggle(next: boolean) {
    if (busy.current) return;
    setOpen(next);
    if (next) void load();
    else {
      generation.current++;
      setStep(undefined);
      setError("");
    }
  }
  async function advance(action?: DiscoveryAction) {
    if (!step || busy.current) return;
    const { review, index } = step;
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const revision = action
        ? await actions.apply(providerId, review.revision, action)
        : review.revision;
      const next = index + 1;
      if (next >= review.missing.length + review.changed.length) {
        setOpen(false);
        setStep(undefined);
      } else setStep({ review: { ...review, revision }, index: next });
    } catch {
      // 提交可能已落盘但刷新时遇到其他写入，旧差异不能原地重试或继续下一项。
      setStep(undefined);
      setError(intl.formatMessage({ id: "settings.modelProvider.discovery.saveFailed" }));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  const missing = step?.review.missing[step.index];
  const changed = step?.review.changed[step.index - step.review.missing.length];
  const total = step ? step.review.missing.length + step.review.changed.length : 0;
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="rounded-lg">
          <Download data-icon="inline-start" aria-hidden="true" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={!saving}
        className="max-h-[calc(100dvh-4rem)] max-w-[min(40rem,calc(100%-2rem))] overflow-y-auto"
      >
        <DialogHeader className="pr-8" aria-live="polite">
          <DialogTitle>
            {missing
              ? intl.formatMessage({ id: "settings.modelProvider.discovery.missing" })
              : changed
                ? intl.formatMessage({ id: "settings.modelProvider.discovery.changed" })
                : title}
            {step && step.index >= 0 && (
              <span className="ml-2 text-ui-sm text-foreground-subtle">
                {step.index + 1} / {total}
              </span>
            )}
          </DialogTitle>
          <DialogDescription className={missing || changed ? "break-all font-mono" : "sr-only"}>
            {missing?.modelId ?? changed?.modelId ?? title}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-ui-base text-destructive">
            {error}
          </p>
        )}
        {!step &&
          (error ? (
            <DialogFooter>
              <Button variant="outline" onClick={() => toggle(false)}>
                {intl.formatMessage({ id: "common.close" })}
              </Button>
              <Button onClick={() => void load()}>
                {intl.formatMessage({ id: "common.retry" })}
              </Button>
            </DialogFooter>
          ) : (
            <p
              role="status"
              className="flex items-center justify-center gap-2 py-8 text-foreground-subtle"
            >
              <LoaderCircle className="size-4 animate-spin" />
              {intl.formatMessage({ id: "common.loading" })}
            </p>
          ))}
        {step && (
          <div key={step.index} inert={saving} aria-busy={saving} className="grid min-w-0 gap-4">
            {missing ? (
              <MissingModel model={missing} advance={advance} />
            ) : changed ? (
              <ChangedModel model={changed} advance={advance} />
            ) : (
              <ChooseModels
                rows={step.review.rows}
                confirmed={step.review.confirmed}
                hasReview={total > 0}
                advance={advance}
                close={() => toggle(false)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChooseModels({
  rows,
  confirmed,
  hasReview,
  advance,
  close,
}: {
  rows: DiscoveryRow[];
  confirmed: string[];
  hasReview: boolean;
  advance: Advance;
  close: () => void;
}) {
  const { intl, locale } = useZCodeIntl();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState(
    () => new Set(rows.filter((row) => !row.existing && !row.nonChat).map((row) => row.modelId)),
  );
  const search = query.trim().toLowerCase();
  const visible = rows.filter(
    (row) => (all || !row.nonChat) && row.modelId.toLowerCase().includes(search),
  );
  const selectable = visible.filter((row) => !row.existing);
  const count = selectable.filter((row) => selected.has(row.modelId)).length;
  function select(items: DiscoveryRow[], checked: boolean) {
    const next = new Set(selected);
    for (const row of items)
      if (checked) next.add(row.modelId);
      else next.delete(row.modelId);
    setSelected(next);
  }
  function submit() {
    const models = rows
      .filter((row) => selected.has(row.modelId))
      .map(({ modelId, fields }) => ({ modelId, fields }));
    advance(models.length || confirmed.length ? { kind: "import", models, confirmed } : undefined);
  }
  const placeholder = intl.formatMessage({ id: "settings.modelProvider.discovery.search" });
  return (
    <>
      <Input
        autoFocus
        type="search"
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-ui-base">
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={count === 0 ? false : count === selectable.length ? true : "indeterminate"}
            disabled={!selectable.length}
            onCheckedChange={(v) => select(selectable, v === true)}
          />
          {intl.formatMessage({ id: "settings.modelProvider.discovery.select" })}
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-foreground-subtle">
          {intl.formatMessage({ id: "settings.modelProvider.discovery.showAll" })}
          <Switch
            size="sm"
            checked={all}
            onCheckedChange={(v) => {
              setAll(v);
              if (!v)
                select(
                  rows.filter((row) => row.nonChat),
                  false,
                );
            }}
          />
        </label>
      </div>
      <div className="max-h-[45dvh] overflow-y-auto rounded-lg border border-input-border bg-input p-1">
        {visible.map((row) => (
          <label
            key={row.modelId}
            className="flex items-center gap-2 rounded-md px-2 py-2 text-ui-base hover:bg-surface-hover"
          >
            <Checkbox
              disabled={row.existing}
              checked={row.existing || selected.has(row.modelId)}
              onCheckedChange={(v) => select([row], v === true)}
              aria-label={row.modelId}
            />
            <span className="min-w-0 flex-1 break-all font-mono">{row.modelId}</span>
            <span className="flex max-w-[55%] flex-wrap items-center justify-end gap-1.5">
              {row.contextWindow && (
                <span className="rounded-md border border-border bg-surface px-1.5 font-mono text-ui-sm text-foreground-subtle">
                  {formatModelContextWindowLabel(row.contextWindow, locale)}
                </span>
              )}
              {row.vision && <ModelInputCapabilityBadge />}
              {row.pendingConfirmation && <PendingBadge />}
              {row.existing && (
                <span className="text-ui-sm text-foreground-subtle">
                  {intl.formatMessage({ id: "settings.modelProvider.discovery.added" })}
                </span>
              )}
            </span>
          </label>
        ))}
        {!visible.length && (
          <p className="py-6 text-center text-ui-base text-foreground-subtle">
            {intl.formatMessage({ id: "settings.modelProvider.discovery.empty" })}
          </p>
        )}
      </div>
      {confirmed.length > 0 && (
        <p className="text-ui-base text-foreground-subtle">
          {intl.formatMessage(
            { id: "settings.modelProvider.discovery.verified" },
            { count: confirmed.length },
          )}
        </p>
      )}
      <DialogFooter>
        {(selected.size > 0 || confirmed.length > 0 || hasReview) && (
          <Button variant="outline" onClick={close}>
            {intl.formatMessage({ id: "common.cancel" })}
          </Button>
        )}
        <Button onClick={submit}>
          {selected.size
            ? intl.formatMessage(
                { id: "settings.modelProvider.discovery.add" },
                { count: selected.size },
              )
            : intl.formatMessage({
                id: confirmed.length
                  ? "common.confirm"
                  : hasReview
                    ? "settings.modelProvider.discovery.check"
                    : "common.close",
              })}
        </Button>
      </DialogFooter>
    </>
  );
}

function MissingModel({
  model,
  advance,
}: {
  model: DiscoveryReview["missing"][number];
  advance: Advance;
}) {
  const { intl } = useZCodeIntl();
  const [deleting, setDeleting] = useState(false);
  const { modelId } = model;
  return (
    <>
      <p className="text-ui-base text-foreground-subtle">
        {deleting
          ? intl.formatMessage({ id: "settings.modelProvider.deleteConfirm" }, { name: modelId })
          : intl.formatMessage({ id: "settings.modelProvider.discovery.unlisted" })}
      </p>
      <DialogFooter>
        {!model.builtin && (
          <Button
            variant={deleting ? "destructive" : "ghost"}
            className={deleting ? "" : "text-destructive"}
            onClick={() => (deleting ? advance({ kind: "delete", modelId }) : setDeleting(true))}
          >
            {intl.formatMessage({ id: "common.delete" })}
          </Button>
        )}
        {deleting ? (
          <Button variant="outline" onClick={() => setDeleting(false)}>
            {intl.formatMessage({ id: "common.cancel" })}
          </Button>
        ) : (
          <>
            {model.enabled && (
              <Button variant="outline" onClick={() => advance({ kind: "disable", modelId })}>
                {intl.formatMessage({ id: "settings.modelProvider.disableAction" })}
              </Button>
            )}
            <Button autoFocus onClick={() => advance()}>
              {intl.formatMessage({ id: "settings.modelProvider.discovery.keep" })}
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
}

const labels = {
  contextWindow: "settings.modelProvider.contextWindow",
  maxOutputTokens: "settings.modelProvider.maxOutputTokens",
  reasoningLevels: "settings.modelProvider.reasoningLevelsOrdered",
  supportsImage: "model.capability.vision",
  supportsVideo: "settings.modelProvider.modality.video",
  supportsPdf: "settings.modelProvider.modality.pdf",
  supportsJsonSchemaOutput: "settings.modelProvider.supportsJsonSchemaOutput",
  supportsNativeWebSearch: "settings.modelProvider.supportsNativeWebSearch",
  supportsMidConversationSystem: "settings.modelProvider.supportsMidConversationSystem",
} as const;

function ChangedModel({
  model,
  advance,
}: {
  model: DiscoveryReview["changed"][number];
  advance: Advance;
}) {
  const { intl, locale } = useZCodeIntl();
  const { keys } = model;
  const [selected, setSelected] = useState(() => new Set(keys));
  function format(value: DiscoveryFields[DiscoveryField]) {
    if (typeof value === "boolean")
      return intl.formatMessage({
        id: value ? "settings.resourceFilter.enabled" : "settings.resourceFilter.disabled",
      });
    if (typeof value === "number") return value.toLocaleString(locale);
    return value?.join(" / ") ?? "—";
  }
  function submit() {
    advance({
      kind: "update",
      modelId: model.modelId,
      fields: model.remote,
      selected: [...selected],
    });
  }
  const grid =
    "grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-2 py-2";
  return (
    <>
      <div className="divide-y divide-border rounded-lg border border-border text-ui-base">
        <div className={grid + " text-ui-sm text-foreground-subtle"}>
          <span />
          <span>{intl.formatMessage({ id: "settings.modelProvider.discovery.current" })}</span>
          <span>{intl.formatMessage({ id: "settings.modelProvider.discovery.remote" })}</span>
        </div>
        {keys.map((key) => (
          <label
            className={grid + " cursor-pointer [overflow-wrap:anywhere] hover:bg-surface-hover"}
            key={key}
          >
            <span className="flex items-center gap-2">
              <Checkbox
                checked={selected.has(key)}
                onCheckedChange={(v) => {
                  const next = new Set(selected);
                  if (v) next.add(key);
                  else next.delete(key);
                  setSelected(next);
                }}
              />
              {intl.formatMessage({ id: labels[key] })}
            </span>
            <span className="text-foreground-subtle">{format(model.local[key])}</span>
            <span className="font-medium">{format(model.remote[key])}</span>
          </label>
        ))}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => advance()}>
          {intl.formatMessage({ id: "settings.modelProvider.discovery.keep" })}
        </Button>
        <Button disabled={!selected.size} onClick={submit}>
          {intl.formatMessage({ id: "settings.modelProvider.discovery.apply" })}
        </Button>
      </DialogFooter>
    </>
  );
}
