# system-prompts-ui

Desktop 设置页「系统提示词」UI 分区模块（见 `spec/desktop-system-prompt-settings.md`）。

不变量：

- 不直接访问 `settingService` 或任何 `Repo`/`Runtime`；仅通过 `SystemPromptsSectionProps` 从 `SettingsPage` 的 `useSettings(localHostServices)` 消费和提交 `SystemPromptSettings`。
- `!isDesktop`（Web / 移动远控）时在根组件早退为纯指引文本，不渲染编辑控件，不写入配置。
- 严格遵守 `DESIGN.md`：只使用 `text-ui-*` 字号梯队、语义化颜色 token、标准圆角层级及 `SettingsFormTextarea` / `useConfirmDialog`。
- 依赖「记忆」或「Token 预算提醒」的分段在前置设置未开启时只显示轻量状态提示，不提供跨分区跳转按钮。
