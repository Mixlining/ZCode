# 普通模型请求头与供应商设置

桌面、Web 和独立 CLI 共用模型适配器。对内置和自定义 API Key 供应商，流式、非流式、重试、标题、压缩和连接测试执行同一规则。官方账号和远端路由的硬禁用、非模型 HTTP、请求体及模型协议保持原状。

## 产品与接口

- Bootstrap 不再生成 User-Agent、HTTP-Referer、X-Title、X-ZCode-App-Version、X-ZCode-Agent、X-Release-Channel、X-Client-Language、X-Client-Timezone、X-Platform、X-Os-Category、X-Os-Version。User-Agent 由 AI SDK 处理。用户可显式设置这些字段，SDK 仍可追加自己的版本信息。
- 继续按 HTTPS 与域名匹配 OpenRouter 的 X-OpenRouter-Title 和 X-OpenRouter-Categories。保留现有鉴权、协议、工具能力、x-session-id 和 OpenCode Go 的 x-opencode-session。显式配置按原合并优先级生效。
- 仅限本地的七个名称为 x-request-id、x-query-id、x-zcode-trace-id、x-zcode-session-type、x-zcode-query-source、x-zcode-session-features、x-zcode-anomaly-guard。保留请求级生成和进程内诊断。每次 HTTP 发送前在副本上按名称忽略大小写移除，包括配置文件中的同名值。直连、代理、自定义 CA、无 logger 路径都执行过滤。独立抓包代理无法再从这些头还原跟踪链。
- 设置页 API Key 下方提供折叠的「自定义请求头」，内置与自定义普通 API Key 供应商均可用。同一供应商下所有模型共享。默认无行，不写空配置。展示个人层已有值，值默认遮罩，可显式显示。编辑、添加和删除沿用供应商草稿和自动保存。删除行时立即提交有效草稿，删除最后一条移除个人覆盖，恢复默认。未修改请求头时保留原配置，不将继承值写入个人层。
- 忽略完全空白的新行。提示名称非法、忽略大小写的重复名称、非法值或占用上述七个名称。无效草稿不得覆盖已有请求头或用旧值发起测试。输入中不记录值，模型请求诊断对任意自定义头值脱敏。个人文件仍为 JSON 明文。

## 状态与顺序

```mermaid
flowchart LR
  UI[供应商卡片草稿] -->|校验并提交| Owner[个人配置 api.headers]
  Owner --> Registry[Registry]
  Registry -->|新建模型时冻结| SDK[AI SDK]
  Context[每次调用的归因上下文] --> SDK
  SDK --> Local[本地诊断]
  Local --> Strip[删除七个内部头]
  Strip --> Network[直连或代理]
```

持久化复用 provider_config.json 的 config.providerConfigRules.providerRules[].config.api.headers 字符串映射及 savePersonalProviderOverlay。沿用按供应商串行保存、版本回写、删除清理和测试前提交。失焦和测试连接触发同一份提交时共享保存结果，失败则不发测试请求。前一次提交未完成时，后续编辑相对已提交的草稿比较，立即撤销或删除也要入队。局部行标识和可见性不持久化。

## 验收

1. 在桌面与 Web 的内置和自定义供应商打开设置，确认默认折叠且无自定义头。添加两个键值对，切换显隐、切换供应商再返回，确认不串值。检查暗色、窄窗口与键盘操作。
2. 通过本地模拟端点测试连接、对话、重试及标题。核对 SDK 默认 UA、显式覆盖、七头缺席、其余会话及协议头保留。对照本地日志确认仍有关联和耗时、无自定义明文值。
3. 分别输入大小写重复名、非法名称和内部保留名，确认不能提交错误值，修正后立即测试应带上最新配置。在上一次保存仍在进行时删除最后一行，重新打开确认无个人覆盖。模拟保存失败并立即测试，确认不发出使用旧配置的测试请求。手动配置的其他字段及已有 API Key 不变。
4. CLI 用拦截的真实 SDK 请求覆盖协议、并发及重试，核对 OpenRouter 域名正反例、OpenCode Go、无 logger、代理前边界及日志脱敏。
