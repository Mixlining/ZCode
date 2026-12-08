# Desktop 系统提示词自定义设置

## 产品范围与生效边界

- 本能力仅在 **ZCode Desktop 本地桌面端** 生效，直接持久化于本机 `AppSettings`（`~/.zcode/v2/setting.json` 的 `systemPromptSettings` 字段）。
- **不包含**：
  - Web 端：设置页展示与「个性化」一致的本地桌面端提示，不读取、不修改也不下发任何提示词覆盖。
  - 独立终端 `zcode-cli`（standalone TUI / headless CLI）：保持原有默认系统提示词与环境变量/启动参数行为。
  - 远端工作区 / 手机远控：保持硬禁用边界（`REMOTE_WORKSPACE_DISABLED = true` / `PHONE_REMOTE_DISABLED = true`）；Host 仅在 `runtimeSurface === "desktop_local_host"` 时通过 `session/requestRuntimePreferences`（`scope: "runtime-materialization"`）下发 `systemPromptSettings`。
- **只存当前配置状态，不存储配置历史版本。**
- **硬禁用边界不变**：`REMOTE_ROLLOUT_DISABLED = true` 与 `DATA_SYNC_DISABLED = true` 严格保持不变；不得恢复远端灰度拉取，不得为 `ZCode Desktop Context` 或配置同步增加网络请求、定时器或常驻后台任务。

### 生效会话类型（纳入 vs 排除）

- **生效范围**（在 Desktop 本地新建时读取当前 `systemPromptSettings`）：
  - 主交互会话（`interactive`）
  - 工作流父会话（`workflow_parent`）
  - 划词侧边对话（`selection_side_chat`）
  - 定时自动化执行会话（由 Desktop 本地新建/调度派发的新会话）
- **明确不生效范围**（UI 中用用户可理解的说明明确告知）：
  - 所有 Subagent（内置 `Explore` / `general-purpose` 及自定义/插件子代理，`subagent_child`）
  - 动态工作流与脚本工作流子代理（`workflow_child` / `nested_workflow_child`）—— 从 `script-workflow-child-runtime.ts` 与 `workflow-facade.ts` 继承父 `runtimeConfig` 时显式剥离 `systemPromptSettings`，`ContextBuilder` 遇到 `isWorkflowActor` 时同样忽略
  - 后台辅助模型任务（会话标题生成、上下文压缩摘要、输入预测、Git 提交信息生成等 sidecar / 轻量请求）
  - 从已有会话 Fork 出的会话（`fork` / `source.kind === "inherit"`）—— 继承父会话既有系统提示词快照与配置，不重新拉取设置覆盖

### 会话生命周期与快照边界

- 修改并保存后，**仅对新开启的会话生效**。
- 复用既有 `PromptSnapshot` 机制（仅主交互回合启用）：
  - 进行中会话及同模型冷恢复（重启应用后继续）的旧会话继续沿用原有系统提示词字节，保持 Prompt Cache 稳定。
  - 进行中会话发生**切换模型**或**上下文压缩（Compact，清除快照）**时，会按当前 `systemPromptSettings` 重新组装系统提示词；该边界在 UI 顶部说明中如实告知用户。
- `ZCode Desktop Context` 随 `# Environment` 运行时公告（`meta_user`）而非 `PromptSnapshot` 发送：
  - 对已有完整 `# Environment` 块的旧会话做同会话冷恢复时，`withDesktopContext` 必须保留历史最近一次公告的 `desktopContext` 与 `desktopContextContent`（若历史关闭则继续保持关闭，若历史使用旧文本则继续使用旧文本），不得因修改系统提示词设置而在冷恢复时突然发出或变更 `# Environment update` / `no longer applies`。

## 内置 10 段系统提示词清单与组装规则

严格按 `apps/zcode-cli/packages/core/src/context/builder.ts` 与 `env-info.ts` 的现有组装顺序一一对应（单源定义在 `@zcode/shared` 的 `system-prompts` 模块）：

| 顺序 | Section ID           | UI 显示名称                                 | 注入位置 / 缓存边界                    | 默认开关 | 原有注入条件（保持不变）                                                         | 动态占位符             |
| ---- | -------------------- | ------------------------------------------- | -------------------------------------- | -------- | -------------------------------------------------------------------------------- | ---------------------- |
| 1    | `cli_prefix`         | CLI 前缀（CLI Prefix）                      | `system[0]`（stable）                  | 开启     | 无条件（始终注入）                                                               | 无                     |
| 2    | `identity`           | Agent 身份与运行规范（Agent Identity）      | `system[1]`（stable，ephemeral cache） | 开启     | 无条件（始终注入）；当存在活跃 Output Style 时默认开场句切为 Output Style 引导语 | `{{deliveryNotice}}`   |
| 3    | `dynamic_behavior`   | 动态行为规范（Dynamic Behavior）            | `system[2]`（dynamic）                 | 开启     | 无条件（始终注入）                                                               | 无                     |
| 4    | `session_guidance`   | 会话能力引导（Session-specific guidance）   | `system[2]`（dynamic）                 | 开启     | 仅当本会话存在 `Skill` 工具且启动时发现 ≥ 1 个可用 Skill 时注入                  | 无                     |
| 5    | `memory`             | 工作区记忆规则（Memory）                    | `system[2]`（dynamic）                 | 开启     | 仅当「记忆」功能开启且存在工作区记忆目录（`memoryRoot`）时注入                   | `{{memoryRoot}}`       |
| 6    | `context_management` | 上下文管理（Context Management）            | `system[2]`（dynamic）                 | 开启     | 无条件（始终注入）                                                               | 无                     |
| 7    | `finishing_work`     | 收尾约束（Finishing Work）                  | `system[2]`（dynamic）                 | 开启     | 无条件（始终注入）                                                               | 无                     |
| 8    | `memory_notes`       | 记忆保存与笔记规范（Memory Notes）          | `system[2]`（dynamic）                 | 开启     | 仅当「记忆」功能开启且存在工作区记忆目录（`memoryRoot`）时注入                   | 无                     |
| 9    | `total_tokens`       | Token 预算声明行（Total Tokens）            | `system[2]`（dynamic）                 | 开启     | 仅当「行为与工具 › Token 预算提醒」开启时注入                                    | 无                     |
| 10   | `desktop_context`    | Desktop 宿主上下文（ZCode Desktop Context） | `# Environment` 公告（`meta_user`）    | **关闭** | 本机开关开启时随新建会话环境公告注入                                             | `{{interactiveViews}}` |

### 原有条件与动态占位符不变量

1. **只增不减的开关门控**：每段设置中的「是否注入」开关是附加总开关。关闭开关保证该段不注入；开启开关后，仍严格遵循该段原有的运行时条件。未满足原条件时不会强行注入。
2. **自定义追加提示词（`customSections`）**：
   - 用户可自由新增、启用/禁用、编辑、删除自定义 `role: "system"` 提示词段。
   - 仅支持基本管理，不支持排序或插入到内置段之间；所有已启用的自定义段按**创建顺序**追加在 `system[2]`（动态系统提示词）末尾。
   - 若 9 个内置 `role: "system"` 段均被关闭而存在已启用的自定义段，`system[2]` 仍只发送自定义段内容（不产生多余前导空行）。
3. **动态占位符语义**：
   - 编辑框中直接可见 `{{deliveryNotice}}`、`{{memoryRoot}}`、`{{interactiveViews}}`。
   - 保留占位符时，运行时按会话真实上下文动态替换（`{{deliveryNotice}}` 按模型是否启用 mid-conversation system turns 切为 MCS 句或 `<system-reminder>` 句；`{{memoryRoot}}` 替换为真实工作区记忆目录；`{{interactiveViews}}` 在支持 Gen UI / Visualize 插件启用时展开为 `### Interactive views` 块，否则折叠移除且不留多余空行）。
   - 用户删除或改写占位符后，运行时按用户编辑后的静态文本原文发送，不强制追加或校验占位符存在。
4. **零破坏默认字节一致性 & Wire 边界**：
   - 当 `systemPromptSettings` 缺省、或各段保持开启且未自定义时（除本机 fork 下 `desktop_context` 默认关闭），`ContextBuilder` 产出的 `systemMessages` 与传统实现逐字节一致。
   - 当 `cli_prefix` 开启且 `identity` 开启时，`identity` 前保留 `\n`（兼容 OpenAI-compatible 适配器对前导 system 消息的 `"".join()` 拼接）；当 `cli_prefix` 被关闭且 `identity` 为首个 system 消息时，省略前导 `\n`。当 `system[0]` 与 `system[1]` 均关闭且存在 `system[2]` 时，省略 `system[2]` 的前导 `\n\n`。
   - 全部 9 个内置 `role: "system"` 段与所有自定义段均关闭时，`systemMessages` 为 `[]`，且 UI 顶部显示醒目警示横幅（仍允许保存/使用）。

## 状态所有者与数据流

```text
Desktop Settings UI (SystemPromptsSection)
  │  read / update({ systemPromptSettings })
  ▼
useSettings(localHostServices) ──► platform.syncAppSettings ──► Desktop Main (通知全窗口 SettingsChanged)
  │  RPC: ServiceChannels.Setting
  ▼
ISettingService (唯一持久化所有者) ──► ~/.zcode/v2/setting.json (AppSettings.systemPromptSettings)
  │
  │  新建会话 / 冷恢复 (仅 runtimeSurface === "desktop_local_host" 且 scope === "runtime-materialization")
  ▼
packages/services/src/node.ts (resolveSessionRuntimePreferences)
  │  JSON-RPC: session/requestRuntimePreferences
  ▼
apps/zcode-cli bootstrap (server-operations.ts: resolveSessionStartupPreferences → createRecord)
  ├── interactive / workflow_parent / selection_side_chat / automation ──► AgentRuntimeConfig.systemPromptSettings
  ├── fork (source.kind === "inherit") ──► 复制父 record 的 systemPromptSettings（不重拉设置）
  └── workflow_child / subagent_child ──► 显式剥离与忽略
        │
        ▼
CLI core (ContextBuilder + PromptSnapshot + withDesktopContext)
  ├── PromptSnapshot 冻结首轮 systemMessages 字节（同模型冷恢复不变；切模/Compact 重建）
  └── EnvironmentSnapshot 保存 desktopContext / desktopContextContent（同会话冷恢复不因改设置而漂移）
```

## 设置界面规范与交互

- **导航位置**：设置在「Agent 能力」分组中，紧邻「个性化」下方（`id: "systemPrompts"`），同步接入设置搜索（`SettingsSearch`）。
- **页面结构（遵守 `DESIGN.md`）**：
  1. **顶部作用范围与生效说明卡片**：清晰交代仅本机 Desktop 新会话生效、切模/Compact 重建规则，以及 Subagent / Workflow 子代理 / Fork / 辅助任务不生效范围。
  2. **全部禁用警示横幅**：当所有 `role: "system"` 段均处于禁用状态时展示警告横幅。
  3. **顶部操作栏**：
     - 「完整组装预览」按钮：打开宽弹窗，支持切换 `midConversationSystem` 与 `Gen UI` 示例条件，展示合并后的 `role: "system"` 组装块（含已启用的追加自定义段）及 `ZCode Desktop Context` 块，并统计字符数与估算 Token 数。
     - 「全部恢复默认」按钮：二次确认后**仅恢复 10 个内置段的默认文案与默认开关状态**，**保留用户新增的自定义追加段不变**。
  4. **10 段内置卡片列表**（按组装顺序排列，默认折叠）：
     - 折叠态：标题、目标标记（系统消息 / 环境上下文）、状态徽章（默认 / 已自定义 / 已禁用）、人话注入条件说明；对依赖前置设置的段（`memory`、`memory_notes` 依赖「记忆」，`total_tokens` 依赖「Token 预算提醒」），当该段开启但前置设置关闭时显示轻量状态提示（**仅提示文字，无跳转按钮**）；右侧为即时生效的启用/禁用 `Switch`。
     - 展开态：默认只读展示当前提示词文本（有占位符时提供「正文编辑 / 替换示例」切换与占位符说明）；点击「自定义修改」进入编辑模式（首次编辑预填默认文本），支持 `Ctrl/Cmd+S` 保存与取消；已自定义段提供单段「恢复默认」（仅恢复该段文案，保留其启用开关状态）。
     - **校验规则**：禁止保存空白或纯空白文本，内联提示「内容不能为空；如需不注入请关闭该段开关」。
  5. **自定义追加提示词列表**：位于 10 段之后，支持添加（名称 + 正文，均不可为空白）、启停开关、编辑（名称与正文）及二次确认删除。

## 人工验收与静态验证清单

本项目按约束不运行 E2E 测试和二进制打包测试，允许 TS 编译与少量关键 CLI 单元测试，并完成全量静态检查：

1. **Settings UI 人工验收场景**：
   - 打开 Desktop 设置 → Agent 能力 → 确认「系统提示词」位于「个性化」正下方；在设置搜索中搜中文或英文关键词可直接跳转。
   - Web 远控打开设置 → Agent 能力 →「系统提示词」，仅显示本地桌面端说明，不读写任何配置。
   - 在 Memory 与 Token 预算提醒关闭时，展开对应卡片可见「前置功能未开启，实际不会注入」提示且无跳转按钮；打开对应开关后提示消失。
   - 对任意内置段点「自定义修改」，确认初始编辑框为默认提示词文本；输入纯空格保存被阻断并提示关闭开关；保存有效修改后，单段显示「已自定义」徽章；点该段「恢复默认」后文案恢复默认且开关状态保持不变。
   - 切换内置段与追加自定义段，打开「完整组装预览」，验证字符数/估算 Token、MCS / `<system-reminder>` 切换与 Gen UI 占位符示例替换；触发「全部恢复默认」，验证 10 段回归默认且自定义追加段完整保留。
   - 关闭所有 9 个内置 `role: "system"` 段及自定义段，顶部出现「当前没有任何系统提示词会注入」警示横幅。
2. **CLI 单元测试与静态门禁**：
   - 运行 `context-builder.test.ts` 与 `runtime-context-announcements.test.ts` 等 CLI 核心测试，覆盖默认字节一致、自定义与占位符替换、原条件保持不变、全关闭边界、自定义段追加顺序、workflowActor / customSystemPrompt 隔离及 `desktop_context` 冷恢复/Fork/Compact 稳定性。
   - 运行 `pnpm typecheck`、`pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit`、`pnpm lint`、`pnpm fmt:check`、`pnpm architecture:check --changed`、`git diff --check`。
