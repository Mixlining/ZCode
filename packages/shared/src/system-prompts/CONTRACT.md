# system-prompts-shared

桌面端系统提示词自定义设置的纯 domain 单源定义模块（见 `spec/desktop-system-prompt-settings.md`）。

不变量：

- 仅定义数据结构、Zod 校验、10 个内置段的默认模板、动态占位符纯渲染与组装预览；不执行任何 IO、网络请求或定时器。
- 前 9 个内置 `role: "system"` 段默认开启，`desktop_context` 默认关闭（保留 `REMOTE_ROLLOUT_DISABLED = true` 下的本机默认态）。
- 所有修改后的文本不允许空白或纯空白字符；关闭某段只能通过 `enabled: false` 控制。
- `resetBuiltinSystemPromptSettings` 仅重置 10 个内置段，保留用户额外追加的 `customSections` 不变。
- `packages/ui` 的设置界面、`packages/shared` 的 `AppSettings` 校验以及 `apps/zcode-cli` 的 `ContextBuilder` 共用本模块契约，确保默认值与预览计算完全一致。
