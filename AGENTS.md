# 仓库工作约定

先读[定制化改造宪法](CUSTOMIZATION.md)。它是本分支相对上游 `main` 的唯一产品约定。上游文档中关于已停用功能的描述只供理解原设计。

## 开工与变更

- 先运行 `node scripts/check-workspace-freshness.mjs`。工具版本看 [mise.toml](mise.toml)，命令看 [package.json](package.json)。保留无关本地改动。
- 只要求定位时先调查，区分证据和假设。发现需要改变设计的缺陷先与用户对齐。修复时用中文注释解释非显然的原因和依据。
- 行为变化先更新对应规格。分支产品取舍只写在改造宪法里，具体行为就近更新领域规格或模块契约，确实缺失时再建。写清状态归属、接口、正反场景和人工验收步骤。涉及时序、跨进程或异步同步时画出所有者与事件顺序。合并过程、版本清单和验证流水留在 Git 或交付报告里。
- 改代码先按 [architecture-governance](.agents/skills/architecture-governance/SKILL.md) 做基线检查并读取相关契约。跨包用公开入口，文件和网络用异步 I/O。复用已有状态所有者和写入路径，不以超时掩盖同步问题。
- UI、服务和 CLI 分别遵循 [UI](packages/ui/AGENTS.md)、[服务](packages/services/AGENTS.md)、[CLI](apps/zcode-cli/AGENTS.md) 的专项规则。改进程、工作区、会话或消息链路前读[运行时边界](docs/agents/runtime-boundaries.md)。协议变化同步共享类型和运行时校验。

## 同步上游

- 以[编译期常量](packages/shared/src/env.ts)固定禁用边界，独立构建脚本保持一致；禁用判定不得改读运行时环境变量、远端配置或靠超时兜底。按「不构造 → 不注册 → 不进入 → 半路拦截」收口，全面检查界面、命令、深链、IPC、启动恢复与服务直调。为减少合并冲突，守卫与上游原逻辑并列，保留实现、组件、协议和翻译，不另写禁用版或预留恢复开关。
- 未装配的服务在同进程用 `getOptional`，跨进程在调用前短路。检查构造副作用、后台重试和旧数据路径，不能只看界面。新增本机调用沿用现有连接身份与释放边界，不接入手机附件桥。
- 不重新引入已移除的 ARMS 启动代码、第一方 OpenTelemetry 依赖、导出器或 OTLP 构建注入。第三方 SDK 的追踪须显式关闭。核对[更新打包边界](docs/desktop/build-time-optional-capabilities.md)，保留本地与普通 Web 的共享产物。
- 保留已发布的表、索引、迁移和校验内容，跳过会改写历史闲时任务与远程任务的业务初始化。

## 验证与交付

- 每次修改后静态消融，核对调用点，去掉不必要的条件、状态、参数、封装和依赖。报告保留理由、净变化和实际检查结果。
- 运行 `pnpm typecheck`、`pnpm lint`、`pnpm fmt:check`、`pnpm architecture:check --changed`、`git diff --check`。Desktop Main 另跑 `pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit`。区分基线问题与新增失败。
- 本地修改后不启动应用、不跑 E2E 或制品构建。App 业务单测已退役，不新增或恢复。App 行为变化先确定可重复的运行时场景，未执行的验收明确标注。工程工具、CLI、CUA 先补回归，按[测试范围](docs/testing/unit-test-quality.md)选择独立入口，工程测试用 `pnpm test:engineering` 或受影响选择。
- 日志、示例和提交不得包含凭据、真实用户数据或内部地址。PR 写清背景、意图、前后行为和验证。修复逐项关联已知工单、触发条件、根因证据与修复机制，未确认处明确标注。
