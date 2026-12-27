/* oxlint-disable eslint(max-lines) -- Settings/Selection Facade 共享同一套 Registry 投影与写入边界。 */
import {
  discoveryActionSchema,
  discoveryModelId,
  discoveryConfig,
  discoveryDiff,
  confirmationValues,
  effectiveFields,
  localDiscoveryFields,
  type DiscoveryAction,
  type DiscoveryReview,
  type RemoteModel,
} from "./discovery/contract.js";
import type { ConfigValidationIssue } from "./config-overlay.js";
import type { ProviderConfigService, ProviderModelMembership } from "./config-service.js";
import type {
  ModelConfigObject,
  ConfirmationField,
  ModelBadge,
  ModelId,
  ProviderConfig,
  ProviderConfigObject,
  ProviderId,
  ProviderTemplateId,
} from "./config/index.js";
import {
  ModelConfigRules,
  ProviderTemplateMap,
  type ProviderConfigRule,
  type ProviderTemplateNameMap,
  type ProviderTemplateLocale,
  parseModelConfig,
  parseProviderConfig,
} from "./config/index.js";
import type { ProviderRegistryView } from "./registry.js";
import {
  serializeRegistryModelConfig,
  serializeRegistryProviderConfig,
  type ProviderConfigResolution,
  type RegistryModelConfigObject,
} from "./resolver.js";
import { resolveInitialModelSelection } from "./model-selection-config.js";
import {
  resolveEffectiveModelSelection,
  type EffectiveModelSelectionResult,
  type ModelSelectionProviderClassifier,
} from "./effective-model-selection.js";
import type { ModelSelection } from "./registry.js";
import type {
  ProviderRegistryServiceChangedEvent,
  ProviderRegistryServiceSnapshot,
} from "./registry-service.js";

export interface ProviderRegistryFacadeSource {
  getSnapshot(): ProviderRegistryServiceSnapshot | null;
  getView(): ProviderRegistryView;
  refresh(reason: string): Promise<ProviderRegistryServiceSnapshot>;
  onDidChange(listener: (event: ProviderRegistryServiceChangedEvent) => void): () => void;
}

export interface ProviderSettingsMutationTarget extends Pick<
  ProviderConfigService,
  "addPersonalModels" | "deletePersonalModel" | "savePersonalModelDraft" | "setPersonalModelEnabled"
> {
  createPersonalProvider(input?: {
    readonly templateId?: ProviderTemplateId;
    readonly providerName?: string;
    readonly locale?: ProviderTemplateLocale;
    readonly initialConfig?: ProviderConfig;
  }): Promise<{ readonly providerId: ProviderId }>;
  savePersonalProviderOverlay(
    providerId: ProviderId,
    config: ProviderConfig,
    membership?: ProviderModelMembership,
    metadata?: Pick<ProviderConfigRule, "providerName" | "templateId" | "enabled">,
  ): Promise<unknown>;
  deletePersonalProvider(providerId: ProviderId): Promise<unknown>;
  reorderPersonalProviders(providerIds: readonly ProviderId[]): Promise<unknown>;
  reorderPersonalModels(
    providerId: ProviderId,
    modelIds: readonly ModelId[],
    membership?: ProviderModelMembership,
  ): Promise<unknown>;
  renamePersonalModel(
    providerId: ProviderId,
    currentModelId: ModelId,
    nextModelId: ModelId,
    membership?: ProviderModelMembership,
  ): Promise<unknown>;
  refresh(reason: string): Promise<ProviderRegistryServiceSnapshot>;
  /** 主动重读上游事实后再刷新 Registry。 */
  refreshSources?(reason: string): Promise<ProviderRegistryServiceSnapshot>;
}

export interface ProviderSettingsModelCandidateView {
  readonly kind: "candidate";
  readonly modelId: ModelId;
  readonly builtin: boolean;
  readonly pendingConfirmationList?: readonly ConfirmationField[];
  readonly badges?: readonly ModelBadge[];
  readonly effectiveBuiltinConfig: ModelConfigObject;
  readonly personalExactConfig?: ModelConfigObject;
  readonly useRecommendedConfig?: boolean;
  readonly effectiveConfig: RegistryModelConfigObject | ModelConfigObject;
  readonly enabled: boolean;
  readonly executable: boolean;
  readonly selectable: boolean;
  readonly issues: readonly ConfigValidationIssue[];
}

export type ProviderSettingsModelView = ProviderSettingsModelCandidateView;

export interface ModelConfigResolution {
  readonly inheritedConfig: ModelConfigObject;
  readonly effectiveConfig: ModelConfigObject;
  readonly issues: readonly ConfigValidationIssue[];
}

export type ResolveModelConfigInput =
  | {
      readonly providerId: ProviderId;
      readonly modelId: ModelId;
    }
  | {
      readonly providerId: ProviderId;
      readonly originalModelId: ModelId;
      readonly modelId: ModelId;
      readonly personalConfig: ModelConfigObject;
    };

export interface SavePersonalModelDraftInput {
  readonly providerId: ProviderId;
  readonly originalModelId: ModelId;
  readonly nextModelId: ModelId;
  readonly personalConfig: ModelConfigObject;
  readonly useRecommendedConfig?: boolean;
  readonly basedOnRevision: number;
}

export interface ProviderSettingsProviderView extends Pick<
  ProviderConfigRule,
  "providerName" | "templateId"
> {
  readonly enabled: boolean;
  readonly accountState?: import("./account-provider-state.js").AccountProviderState;
  readonly providerId: ProviderId;
  /** 当前 Effective Config 是否已经进入 Registry，可用于模型选择和创建。 */
  readonly executable: boolean;
  readonly effectiveBuiltinConfig?: ProviderConfigObject;
  readonly personalConfig?: ProviderConfigObject;
  readonly effectiveConfig: ProviderConfigObject;
  readonly issues: readonly ConfigValidationIssue[];
  readonly models: readonly ProviderSettingsModelView[];
}

export interface ProviderSettingsTemplateView {
  readonly templateId: ProviderTemplateId;
  readonly templateNameMap: ProviderTemplateNameMap;
  readonly config: ProviderConfigObject;
}

export interface ProviderSettingsView {
  readonly revision: number;
  readonly providerTemplates: readonly ProviderSettingsTemplateView[];
  readonly providerOrder: readonly ProviderId[];
  readonly providers: readonly ProviderSettingsProviderView[];
}

export interface ProviderSettingsCreationResult {
  readonly providerId: ProviderId;
  readonly view: ProviderSettingsView;
}

export interface ModelSelectionModelView {
  readonly modelId: ModelId;
  readonly config: RegistryModelConfigObject;
}

export interface ModelSelectionProviderView extends Pick<
  ProviderConfigRule,
  "providerName" | "templateId"
> {
  readonly providerId: ProviderId;
  readonly config: ProviderConfigObject;
  readonly models: readonly ModelSelectionModelView[];
}

export interface ModelSelectionViewInput {
  readonly selection: ModelSelection | null;
}

export interface ModelSelectionView extends Partial<EffectiveModelSelectionResult> {
  readonly revision: number;
  readonly providers: readonly ModelSelectionProviderView[];
  readonly preferredSelection?: ModelSelection;
}

export class ProviderSettingsFacade {
  readonly #source: ProviderRegistryFacadeSource;
  readonly #mutations?: ProviderSettingsMutationTarget;
  readonly #providerMutationTails = new Map<ProviderId, Promise<unknown>>();

  constructor(source: ProviderRegistryFacadeSource, mutations?: ProviderSettingsMutationTarget) {
    this.#source = source;
    this.#mutations = mutations;
  }

  getView(): ProviderSettingsView {
    const snapshot = requireSnapshot(this.#source);
    return createProviderSettingsView({
      revision: snapshot.registry.revision,
      zcodeBuiltinProviders: snapshot.config.zcodeBuiltinProviders,
      zcodeBuiltinProviderTemplates: snapshot.config.zcodeBuiltinProviderTemplates,
      personalProviders: snapshot.config.personalProviders,
      personalModels: snapshot.config.personalModels,
      resolution: snapshot.resolution,
      accountStates: snapshot.account.states,
    });
  }

  async refresh(reason: string): Promise<ProviderSettingsView> {
    if (this.#mutations?.refreshSources) {
      await this.#mutations.refreshSources(`settings:${reason}`);
    } else {
      await this.#source.refresh(reason);
    }
    return this.getView();
  }

  resolveModelConfig(input: ResolveModelConfigInput): ModelConfigResolution {
    const snapshot = requireSnapshot(this.#source);
    const provider = requireEffectiveProvider(snapshot, input.providerId);
    if (!("personalConfig" in input)) {
      const modelRules = ModelConfigRules.composeEffective(
        snapshot.config.zcodeBuiltinModelRules,
        snapshot.config.personalModels,
      );
      const config = modelRules.resolve({
        providerId: input.providerId,
        templateId: provider.templateId,
        modelId: input.modelId,
        apiType: provider.config.api?.type,
        baseUrl: provider.config.api?.baseUrl,
      });
      return Object.freeze({
        inheritedConfig: config.toJSON(),
        effectiveConfig: config.toJSON(),
        issues: Object.freeze([
          ...config.validateComplete(["providers", input.providerId, "models", input.modelId]),
        ]),
      });
    }

    const personalConfig = parseModelConfig(input.personalConfig);
    const inheritedConfig = snapshot.config.zcodeBuiltinModelRules.resolve({
      providerId: input.providerId,
      templateId: provider.templateId,
      modelId: input.modelId,
      apiType: provider.config.api?.type,
      baseUrl: provider.config.api?.baseUrl,
    });
    let personalRules = snapshot.config.personalModels;
    if (input.originalModelId !== input.modelId) {
      personalRules = personalRules.renameExactModel(
        input.providerId,
        input.originalModelId,
        input.modelId,
      );
    }
    // 此入口预览智能配置草稿；固定模式不请求推荐，重新开启时不能沿用旧固定标记。
    personalRules = personalRules.setExact(input.providerId, input.modelId, personalConfig, true);
    const config = ModelConfigRules.composeEffective(
      snapshot.config.zcodeBuiltinModelRules,
      personalRules,
    ).resolve({
      providerId: input.providerId,
      templateId: provider.templateId,
      modelId: input.modelId,
      apiType: provider.config.api?.type,
      baseUrl: provider.config.api?.baseUrl,
    });
    return Object.freeze({
      inheritedConfig: inheritedConfig.toJSON(),
      effectiveConfig: config.toJSON(),
      issues: Object.freeze([
        ...config.validateComplete(["providers", input.providerId, "models", input.modelId]),
      ]),
    });
  }

  onDidChange(listener: (view: ProviderSettingsView) => void): () => void {
    return this.#source.onDidChange(() => listener(this.getView()));
  }

  createPersonalProvider(input?: {
    readonly templateId?: ProviderTemplateId;
    readonly providerName?: string;
    readonly locale?: ProviderTemplateLocale;
    readonly initialConfig?: ProviderConfigObject;
  }): Promise<ProviderSettingsCreationResult> {
    return this.#mutateWithResult("create-provider", (target) =>
      target.createPersonalProvider({
        ...(input?.templateId ? { templateId: input.templateId } : {}),
        ...(input?.providerName ? { providerName: input.providerName } : {}),
        ...(input?.locale ? { locale: input.locale } : {}),
        ...(input?.initialConfig
          ? { initialConfig: parseProviderConfig(input.initialConfig) }
          : {}),
      }),
    ).then(({ result, view }) => ({ providerId: result.providerId, view }));
  }

  savePersonalProviderOverlay(
    providerId: ProviderId,
    config: ProviderConfigObject,
    metadata?: Pick<ProviderConfigRule, "providerName" | "templateId" | "enabled">,
  ): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "save-provider", (target) =>
      target.savePersonalProviderOverlay(
        providerId,
        parseProviderConfig(config),
        this.#modelMembership(providerId),
        metadata,
      ),
    );
  }

  deletePersonalProvider(providerId: ProviderId): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "delete-provider", (target) =>
      target.deletePersonalProvider(providerId),
    );
  }

  reorderPersonalProviders(providerIds: readonly ProviderId[]): Promise<ProviderSettingsView> {
    return this.#mutate("reorder-providers", (target) =>
      target.reorderPersonalProviders(providerIds),
    );
  }

  reorderPersonalModels(
    providerId: ProviderId,
    modelIds: readonly ModelId[],
  ): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "reorder-models", (target) =>
      target.reorderPersonalModels(providerId, modelIds, this.#modelMembership(providerId)),
    );
  }

  addPersonalModel(
    providerId: ProviderId,
    modelId: ModelId,
    config: ModelConfigObject,
    useRecommendedConfig?: boolean,
  ): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "add-model", (target) =>
      target.addPersonalModels(
        providerId,
        [{ modelId, config: parseModelConfig(config), useRecommendedConfig }],
        this.#modelMembership(providerId),
      ),
    );
  }

  async discoverModels(
    providerId: ProviderId,
    load: (config: ProviderConfigObject) => Promise<RemoteModel[]>,
  ): Promise<DiscoveryReview> {
    await this.waitForProviderOperations(providerId);
    const snapshot = requireSnapshot(this.#source);
    const { provider, apiType } = requireDiscoveryProvider(snapshot, providerId);
    const catalog = await load(provider.config.toJSON());
    if (this.#source.getSnapshot() !== snapshot)
      throw new Error("Provider Settings snapshot revision conflict");
    const configured = provider.models.map((model) => ({
      model,
      config: model.config.toJSON(),
      id: discoveryModelId(apiType, model.modelId),
      pending: snapshot.config.personalModels.getExactRule(providerId, model.modelId)
        ?.pendingConfirmationList,
    }));
    const existing = new Map(configured.map((entry) => [entry.id, entry]));
    const remote = new Map(catalog.map((row) => [row.modelId, row]));
    const currentBadges = snapshot.config.personalProviders.modelBadgesById(providerId);
    const review: DiscoveryReview = {
      revision: snapshot.registry.revision,
      confirmed: [],
      badgeChanges: 0,
      missing: [],
      changed: [],
      rows: catalog.map((row) => {
        const entry = existing.get(row.modelId);
        const config =
          entry?.config ??
          snapshot.config.zcodeBuiltinModelRules
            .resolve({
              providerId,
              modelId: row.modelId,
              templateId: provider.templateId,
              apiType,
              baseUrl: provider.config.api?.baseUrl,
            })
            .toJSON();
        return {
          ...row,
          existing: !!entry,
          pendingConfirmationList: entry ? entry.pending : localDiscoveryFields(row.fields),
          // 尚未应用的远端差异不能被提示为本地补全值。
          local: confirmationValues(config),
        };
      }),
    };
    for (const { model, config, id, pending } of configured) {
      const row = remote.get(id);
      const fields = row?.fields;
      if (JSON.stringify(currentBadges.get(model.modelId)) !== JSON.stringify(row?.badges))
        review.badgeChanges++;
      currentBadges.delete(model.modelId);
      if (!fields) {
        review.missing.push({
          modelId: model.modelId,
          builtin: model.source === "builtin",
          enabled: model.enabled,
        });
        continue;
      }
      const local = effectiveFields(config);
      const keys = discoveryDiff(local, fields);
      if (keys.length) {
        review.changed.push({ modelId: model.modelId, local, remote: fields, keys });
      } else {
        // 同值不会写成个人覆盖。只扣除本次已核实的字段，跨多次获取也能保留进度。
        const verified = pending?.filter((key) => fields[key] !== undefined);
        if (verified?.length) review.confirmed.push({ modelId: model.modelId, fields: verified });
      }
    }
    // 已不在成员中的继承模型也要清退，避免以后重现时带回旧声明。
    review.badgeChanges += currentBadges.size;
    return review;
  }

  applyModelDiscovery(
    providerId: ProviderId,
    revision: number,
    input: DiscoveryAction,
  ): Promise<ProviderSettingsView> {
    const action = discoveryActionSchema.parse(input);
    return this.#queueProvider(providerId, async () => {
      const snapshot = requireSnapshot(this.#source);
      if (snapshot.registry.revision !== revision)
        throw new Error("Provider Settings revision conflict");
      const { result, view } = await this.#mutateWithResult("model-discovery", (target) =>
        this.#writeDiscovery(target, snapshot, providerId, action),
      );
      // 文件解锁到 Registry 刷新之间其他窗口也能写入。不能用它的新版本认可旧差异。
      const published = requireSnapshot(this.#source);
      if (
        published.registry.revision !== view.revision ||
        published.config.personalRevision !== result.revision ||
        published.config.zcodeBuiltinRevision !== snapshot.config.zcodeBuiltinRevision ||
        published.sourceRevisions.account !== snapshot.sourceRevisions.account
      )
        throw new Error("Provider Settings revision conflict");
      return view;
    });
  }

  #writeDiscovery(
    target: ProviderSettingsMutationTarget,
    snapshot: ProviderRegistryServiceSnapshot,
    providerId: ProviderId,
    action: DiscoveryAction,
  ) {
    const { provider, apiType } = requireDiscoveryProvider(snapshot, providerId);
    const membership = this.#modelMembership(providerId, snapshot);
    if (action.kind === "import") {
      const existing = new Set(
        provider.models.map((model) => discoveryModelId(apiType, model.modelId)),
      );
      const entries = action.models.map(({ modelId, fields }) => {
        if (modelId !== discoveryModelId(apiType, modelId) || existing.has(modelId))
          throw new Error("Invalid new model");
        const builtin =
          fields.reasoningLevels &&
          snapshot.config.zcodeBuiltinModelRules.resolve({
            providerId,
            modelId,
            templateId: provider.templateId,
            apiType,
            baseUrl: provider.config.api?.baseUrl,
          });
        return {
          modelId,
          config: discoveryConfig(fields, apiType, builtin?.optionSpecs?.reasoningLevel?.map),
          pendingConfirmationList: localDiscoveryFields(fields),
          useRecommendedConfig: true,
        };
      });
      if (apiType !== "anthropic-messages" && action.modelBadges.length)
        throw new Error("Invalid protocol for model badges");
      return target.addPersonalModels(
        providerId,
        entries,
        membership,
        action.confirmed,
        action.modelBadges,
      );
    }
    const { modelId } = action;
    if (action.kind === "delete")
      return target.deletePersonalModel(providerId, modelId, membership);
    if (action.kind === "disable")
      return target.setPersonalModelEnabled(providerId, modelId, false, membership);
    const model = provider.models.find((item) => item.modelId === modelId);
    if (!model) throw new Error("Missing model");
    const rule = snapshot.config.personalModels.getExactRule(providerId, modelId);
    const personal = snapshot.config.personalModels.getExact(providerId, modelId);
    const differences = discoveryDiff(effectiveFields(model.config.toJSON()), action.fields);
    if (!action.selected.every((key) => differences.includes(key)))
      throw new Error("Invalid model changes");
    const selected = Object.fromEntries(action.selected.map((key) => [key, action.fields[key]]));
    const useRecommendedConfig = rule?.type !== "manual-provider-model";
    const config = discoveryConfig(
      selected,
      apiType,
      model.effectiveBuiltinConfig.optionSpecs?.reasoningLevel?.map,
      personal,
      useRecommendedConfig,
    );
    return target.savePersonalModelDraft(
      providerId,
      modelId,
      modelId,
      config,
      snapshot.config.personalRevision,
      useRecommendedConfig,
      membership,
      rule?.pendingConfirmationList?.filter(
        (key) =>
          action.fields[key] === undefined ||
          (differences.includes(key) && !action.selected.includes(key)),
      ),
    );
  }

  renamePersonalModel(
    providerId: ProviderId,
    currentModelId: ModelId,
    nextModelId: ModelId,
  ): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "rename-model", (target) =>
      target.renamePersonalModel(
        providerId,
        currentModelId,
        nextModelId,
        this.#modelMembership(providerId),
      ),
    );
  }

  deletePersonalModel(providerId: ProviderId, modelId: ModelId): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "delete-personal-model", (target) =>
      target.deletePersonalModel(providerId, modelId, this.#modelMembership(providerId)),
    );
  }

  savePersonalModelDraft(input: SavePersonalModelDraftInput): Promise<ProviderSettingsView> {
    return this.#mutateProvider(input.providerId, "save-model-draft", async (target) => {
      const snapshot = requireSnapshot(this.#source);
      if (snapshot.registry.revision !== input.basedOnRevision) {
        throw new Error(
          `Provider Settings revision conflict: expected ${input.basedOnRevision}, current ${snapshot.registry.revision}`,
        );
      }
      const parsedConfig = parseModelConfig(input.personalConfig);
      await target.savePersonalModelDraft(
        input.providerId,
        input.originalModelId,
        input.nextModelId,
        parsedConfig,
        snapshot.config.personalRevision,
        input.useRecommendedConfig,
        this.#modelMembership(input.providerId, snapshot),
      );
    });
  }

  setPersonalModelEnabled(
    providerId: ProviderId,
    modelId: ModelId,
    enabled: boolean,
  ): Promise<ProviderSettingsView> {
    return this.#mutateProvider(providerId, "set-model-enabled", (target) =>
      target.setPersonalModelEnabled(
        providerId,
        modelId,
        enabled,
        this.#modelMembership(providerId),
      ),
    );
  }

  #modelMembership(
    providerId: ProviderId,
    snapshot = requireSnapshot(this.#source),
  ): ProviderModelMembership {
    const provider = snapshot.resolution.resolvedProviders.find(
      (item) => item.providerId === providerId,
    );
    if (!provider) throw new Error(`Provider 不存在: ${providerId}`);
    // 配置成员与可执行模型不是同一名单：禁用、无权益和不完整模型仍可编辑。
    // Account 的空/替换名单也必须原样使用，不能再与静态 Built-in 取并集。
    return Object.freeze({
      providerId,
      inheritedModelIds: Object.freeze(
        provider.models.filter((model) => model.source === "builtin").map((model) => model.modelId),
      ),
      personalRevision: snapshot.config.personalRevision,
      assertCurrent: () => {
        if (this.#source.getSnapshot() !== snapshot)
          throw new Error("Provider Settings snapshot revision conflict");
      },
    });
  }

  async #mutate(
    reason: string,
    operation: (target: ProviderSettingsMutationTarget) => Promise<unknown>,
  ): Promise<ProviderSettingsView> {
    return (await this.#mutateWithResult(reason, operation)).view;
  }

  #mutateProvider(
    providerId: ProviderId,
    reason: string,
    operation: (target: ProviderSettingsMutationTarget) => Promise<unknown>,
  ): Promise<ProviderSettingsView> {
    return this.#queueProvider(providerId, () => this.#mutate(reason, operation));
  }

  #queueProvider(
    providerId: ProviderId,
    operation: () => Promise<ProviderSettingsView>,
  ): Promise<ProviderSettingsView> {
    const previous = this.#providerMutationTails.get(providerId) ?? Promise.resolve();
    const waitForPrevious = previous.catch(() => undefined);
    const result = waitForPrevious.then(operation);
    this.#providerMutationTails.set(providerId, result);
    const cleanup = () => {
      if (this.#providerMutationTails.get(providerId) === result) {
        this.#providerMutationTails.delete(providerId);
      }
    };
    void result.then(cleanup, cleanup);
    return result;
  }

  async waitForProviderOperations(providerId: ProviderId): Promise<void> {
    await this.#providerMutationTails.get(providerId);
  }

  async #mutateWithResult<TResult>(
    reason: string,
    operation: (target: ProviderSettingsMutationTarget) => Promise<TResult>,
  ): Promise<{ readonly result: TResult; readonly view: ProviderSettingsView }> {
    if (!this.#mutations) throw new Error("ProviderSettingsFacade 未配置写入目标");
    const result = await operation(this.#mutations);
    await this.#mutations.refresh(`settings:${reason}`);
    return { result, view: this.getView() };
  }
}

export class ModelSelectionFacade {
  readonly #source: ProviderRegistryFacadeSource;
  readonly #classifyProvider: ModelSelectionProviderClassifier;
  readonly #resolveLegacyReasoningLevel?: (
    snapshot: ProviderRegistryServiceSnapshot,
    selection: ModelSelection,
  ) => string | undefined;

  constructor(
    source: ProviderRegistryFacadeSource,
    classifyProvider: ModelSelectionProviderClassifier = () => "ordinary",
    resolveLegacyReasoningLevel?: (
      snapshot: ProviderRegistryServiceSnapshot,
      selection: ModelSelection,
    ) => string | undefined,
  ) {
    this.#source = source;
    this.#classifyProvider = classifyProvider;
    this.#resolveLegacyReasoningLevel = resolveLegacyReasoningLevel;
  }

  getView(
    configuredDefault?: ModelSelection,
    revision?: number,
    input?: ModelSelectionViewInput,
  ): ModelSelectionView {
    // 账号事实与候选从同一已应用快照读取；不把最新 Settings 配给旧 Registry。
    const snapshot = input ? requireSnapshot(this.#source) : this.#source.getSnapshot();
    const registry = snapshot?.registry ?? this.#source.getView();
    const resolveLegacyReasoningLevel =
      snapshot && this.#resolveLegacyReasoningLevel
        ? (selection: ModelSelection) => this.#resolveLegacyReasoningLevel!(snapshot, selection)
        : undefined;
    // 默认偏好只归一化档位，不借此改写账号身份或保存配置。
    const normalizedDefault =
      configuredDefault && resolveLegacyReasoningLevel
        ? (resolveEffectiveModelSelection({
            selection: configuredDefault,
            registry,
            classifyProvider: () => "ordinary",
            resolveLegacyReasoningLevel,
          }).effectiveSelection ?? undefined)
        : configuredDefault;
    const initial = resolveInitialModelSelection({
      registry,
      configuredDefault: normalizedDefault,
    });
    return Object.freeze({
      revision: revision ?? registry.revision,
      providers: Object.freeze(
        registry.providers
          .filter((provider) => provider.config.visibility !== "hidden")
          .map(projectModelSelectionProviderView),
      ),
      ...(initial.source === "none" ? {} : { preferredSelection: initial.selection }),
      ...(input
        ? resolveEffectiveModelSelection({
            selection: input.selection,
            registry,
            accountStates: snapshot?.account.states,
            classifyProvider: this.#classifyProvider,
            resolveLegacyReasoningLevel,
          })
        : {}),
    });
  }

  onDidChange(listener: (view: ModelSelectionView) => void): () => void {
    return this.#source.onDidChange(() => listener(this.getView()));
  }
}

/** 把一个已进入 Registry 的 Provider 投影为标准模型选择候选。调用方负责产品作用域。 */
export function projectModelSelectionProviderView(
  provider: ProviderRegistryView["providers"][number],
): ModelSelectionProviderView {
  return Object.freeze({
    providerId: provider.providerId,
    providerName: provider.providerName,
    templateId: provider.templateId,
    config: serializeRegistryProviderConfig(provider.config),
    models: Object.freeze(
      provider.models.map((model) =>
        Object.freeze({
          modelId: model.modelId,
          config: serializeRegistryModelConfig(model.config),
        }),
      ),
    ),
  });
}

function requireSnapshot(source: ProviderRegistryFacadeSource): ProviderRegistryServiceSnapshot {
  const snapshot = source.getSnapshot();
  if (!snapshot) throw new Error("ProviderRegistryService 尚未 start()");
  return snapshot;
}

function requireDiscoveryProvider(
  snapshot: ProviderRegistryServiceSnapshot,
  providerId: ProviderId,
) {
  const provider = snapshot.resolution.resolvedProviders.find(
    (item) => item.providerId === providerId,
  );
  const apiType = provider?.config.api?.type;
  if (
    !provider ||
    !apiType ||
    provider.config.visibility === "hidden" ||
    provider.config.access?.type !== "api-key"
  )
    throw new Error("Invalid provider");
  return { provider, apiType };
}

function requireEffectiveProvider(
  snapshot: ProviderRegistryServiceSnapshot,
  providerId: ProviderId,
): ProviderConfigRule {
  const provider = snapshot.resolution.effectiveProviders.getRule(providerId);
  if (!provider) throw new Error(`Provider 不存在: ${providerId}`);
  return provider;
}

function createProviderSettingsView(input: {
  revision: number;
  zcodeBuiltinProviders: ProviderRegistryServiceSnapshot["config"]["zcodeBuiltinProviders"];
  zcodeBuiltinProviderTemplates: ProviderRegistryServiceSnapshot["config"]["zcodeBuiltinProviderTemplates"];
  personalProviders: ProviderRegistryServiceSnapshot["config"]["personalProviders"];
  personalModels: ProviderRegistryServiceSnapshot["config"]["personalModels"];
  resolution: ProviderConfigResolution;
  accountStates?: import("./account-provider-state.js").AccountProviderStates;
}): ProviderSettingsView {
  const executableProviderIds = new Set(
    input.resolution.registryProviders.map((provider) => provider.providerId),
  );
  const projectProvider = (provider: (typeof input.resolution.resolvedProviders)[number]) => {
    const personalConfig = input.personalProviders.get(provider.providerId);
    const badges =
      provider.config.api?.type === "anthropic-messages"
        ? input.personalProviders.modelBadgesById(provider.providerId)
        : undefined;
    return Object.freeze({
      providerId: provider.providerId,
      providerName: provider.providerName,
      templateId: provider.templateId,
      enabled: provider.enabled,
      ...(input.accountStates?.[provider.providerId]
        ? { accountState: input.accountStates[provider.providerId] }
        : {}),
      executable: executableProviderIds.has(provider.providerId),
      ...(provider.templateConfig ? { templateConfig: provider.templateConfig.toJSON() } : {}),
      ...(provider.effectiveBuiltinConfig
        ? { effectiveBuiltinConfig: provider.effectiveBuiltinConfig.toJSON() }
        : {}),
      ...(personalConfig ? { personalConfig: personalConfig.toJSON() } : {}),
      effectiveConfig: provider.config.toJSON(),
      issues: provider.providerIssues,
      models: Object.freeze(
        provider.models.map((model) => {
          const personalModelConfig = input.personalModels.getExact(
            provider.providerId,
            model.modelId,
          );
          const personalModelRule = input.personalModels.getExactRule(
            provider.providerId,
            model.modelId,
          );
          return Object.freeze({
            kind: model.kind,
            modelId: model.modelId,
            builtin: model.source === "builtin",
            pendingConfirmationList: personalModelRule?.pendingConfirmationList,
            badges: badges?.get(model.modelId),
            effectiveBuiltinConfig: model.effectiveBuiltinConfig.toJSON(),
            ...(personalModelConfig ? { personalExactConfig: personalModelConfig.toJSON() } : {}),
            ...(personalModelRule
              ? { useRecommendedConfig: personalModelRule.type !== "manual-provider-model" }
              : {}),
            effectiveConfig: model.config.toJSON(),
            enabled: model.enabled,
            executable: model.executable,
            selectable: model.selectable,
            issues: model.issues,
          });
        }),
      ),
    });
  };
  const visibleProviders = input.resolution.resolvedProviders.filter(
    (provider) => provider.config.visibility !== "hidden",
  );
  const configuredProviders = visibleProviders;
  return Object.freeze({
    revision: input.revision,
    providerTemplates: Object.freeze(
      (input.zcodeBuiltinProviderTemplates ?? ProviderTemplateMap.empty())
        .entries()
        .map(([templateId, template]) =>
          Object.freeze({
            templateId,
            templateNameMap: template.templateNameMap,
            config: template.config.toJSON(),
          }),
        ),
    ),
    providerOrder: Object.freeze(
      configuredProviders
        .filter((provider) => provider.config.group === "standard-personal")
        .map((provider) => provider.providerId),
    ),
    providers: Object.freeze(configuredProviders.map(projectProvider)),
  });
}
