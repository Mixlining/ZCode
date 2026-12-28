# 桌面构建边界

[定制化改造原则](../../CUSTOMIZATION.md)约定了本分支的功能范围。运行时配置不能覆盖[编译期常量](../../packages/shared/src/env.ts)。

桌面更新还涉及 [Main](../../packages/desktop/src/main/autoUpdater.ts)、[资源准备](../../packages/desktop/scripts/ensure-local-runtime-assets.mjs)和[打包](../../packages/desktop/electron-builder.config.js)。同步时核对这三处与桌面包脚本，跳过更新专用工具，保留本地运行和安装所需的辅助程序。
