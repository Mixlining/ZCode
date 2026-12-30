# 界面语言（UI Locales）

## 支持的语言

| Locale  | 本名（菜单显示） | 文案表                                  |
| ------- | ---------------- | --------------------------------------- |
| `zh-CN` | 简体中文         | `packages/ui/src/i18n/locales/zh-CN.ts` |
| `en-US` | English          | `packages/ui/src/i18n/locales/en-US.ts` |

本定制分支永久仅保留**简体中文（`zh-CN`）与英文（`en-US`）**（见 [CUSTOMIZATION.md](../../CUSTOMIZATION.md)），其余 8 种语言包及对应的多语言降级兼容逻辑已彻底删除，后续同步上游时不合并、不重新引入。

唯一事实源：`packages/shared/src/protocol.ts` 的 `SUPPORTED_LOCALES`（`Locale` 类型由它推导）。
本名表 `LOCALE_NATIVE_NAMES` 与辅助函数在 `packages/shared/src/locale.ts`。
设置页语言下拉、侧栏个人菜单「界面语言」和 `LocaleSwitcher` 都按 `SUPPORTED_LOCALES` 渲染，
选项显示本名，不随界面语言翻译。手机 Web 远控复用同一个设置页组件。

## 跟随系统

`resolveLocaleFromLanguageTag(tag)`：`zh*`→`zh-CN`（含繁体），其它与空值一律→`en-US`。
Main（`resolveSystemApplicationLocale`）、Renderer（`navigator.language`）、ErrorBoundary 统一调用它。

## 回退策略

1. 文案：`zh-CN` 与 `en-US` 均为完整文案表（`i18n/localeMessages.ts`）。
2. `toZhOrEnLocale(locale)` 保留导出，以兼容上游存量两语调用点（减少合并冲突）：中文走中文，其它走英文。
3. 不翻译的内容：日志、协议值、命令、错误码、服务端回传的内容。

## X-Client-Language

规则：发往 ZCode/BigModel 服务端的请求，`X-Client-Language` 等于当前界面语言的 BCP-47 值
（`zh-CN` 或 `en-US`），切换后下一个请求立即生效。详细链路见
[ZCode Endpoint Client Language Header](../zcode-endpoint-client-language-header.md)。

## setting.json 存储格式

本分支已移除 `uiLocale` / `uiLocalePreference` 四字段双写降级桥，直接读写 `locale` 与 `localePreference`：

- 写：`settingService` 直接落盘 `settings.locale` 与 `settings.localePreference`。
- 读：`appSettingsSchema` 对读盘字段使用 `localeSchema.catch("en-US").default("zh-CN")` 与 `localePreferenceSchema.catch("en-US").default("system")`；字段缺失走默认值，遇到已移除或未知语言字符串时自动回落为 `en-US`，不会导致整份设置校验失败或被重置。
- Main 冷启动同步读取（`desktopApplicationLocaleBootstrap.ts`）：直接读取 `raw.locale`；合法中/英原样返回，非空未知语言字符串回落 `"en-US"`，缺失返回 `undefined`（交由 app ready 按系统语言解析）。
- 渲染进程 localStorage `zcode-locale-preference` 若残留未知值，读取时会被 `isLocalePreference` 忽略，由 `settingService` 接管。
- E2E：`settings/general/settings-client-language-header.test.ts` 的 `CLH-03` 断言未知持久化语言冷启动后回落 `en-US`。

## 维护边界

- 本分支不再新增中英以外的界面语言；工程测试 `packages/desktop/test/electronBuilderLanguages.test.ts` 会校验 `SUPPORTED_LOCALES` 与 `packages/ui/src/i18n/locales/` 目录仅包含 `zh-CN` 与 `en-US`。

## 已知限制

- 界面语言不决定 Agent（`apps/zcode-cli`）的回复语言。回复语言是「行为与工具」里单独的设置，留空时模型按对话语言回复，
  见 [Agent 回复语言](agent-reply-language.md)。Agent 请求头的语言见上文 X-Client-Language。
