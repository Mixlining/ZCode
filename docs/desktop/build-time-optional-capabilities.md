# 桌面构建边界

[定制化改造原则](../../CUSTOMIZATION.md)约定了本分支的功能范围。运行时配置不能覆盖[编译期常量](../../packages/shared/src/env.ts)。

桌面更新还涉及 [Main](../../packages/desktop/src/main/autoUpdater.ts)、[资源准备](../../packages/desktop/scripts/ensure-local-runtime-assets.mjs)和[打包](../../packages/desktop/electron-builder.config.js)。同步时核对这三处与桌面包脚本，跳过更新专用工具，保留本地运行和安装所需的辅助程序。

远程工作区（SSH / WSL / Docker）的 `linux-x64` 与 `linux-arm64` 运行资产由本分支源码构建（运行时与编译目标均对齐 Node.js `24.24.0`），经 [资源准备](../../packages/desktop/scripts/prepare-runtime-assets.mjs)与[打包](../../packages/desktop/electron-builder.config.js)随 `extraResources` 离线内置到 `resources/remote-assets/releases/<version>/`，不回退官方 CDN。本地开发或测试可显式设置 `ZCODE_SKIP_REMOTE_ASSETS=1` 跳过准备与打包该资产。

桌面端系统壳层集成（[打包配置](../../packages/desktop/electron-builder.config.js)中的 `fileAssociations` / `protocols`，以及主进程、Preload、Renderer 与 UI 侧的系统文件关联、文件夹右键菜单和 `zcode://` 协议注册与外部深链路由）由编译期常量 `OS_SHELL_INTEGRATION_DISABLED` 永久硬禁用（`packages/shared/src/env.ts` 与 `packages/desktop/electron-builder.config.js` 保持同步）。纯命令行 `--open-workspace <dir>` 与应用内只读文件打开/预览能力保持启用。
