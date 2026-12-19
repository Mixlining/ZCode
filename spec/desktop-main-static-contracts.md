# Desktop Main 静态契约

## 规则与所有权

- Desktop Main 的独立 TypeScript 检查必须覆盖窗口、浏览器、存储及下载等入口；类型错误不能因为根工程检查通过而被视为通过。
- Main 创建 Local Host 的初始化消息必须包含内置供应商配置文件路径。窗口生命周期只生成其余字段，由 Main 的进程装配入口补齐路径后再发送给 Host。
- 跨包类型从公开入口导入；共享消息类型以 `@zcode/shared` 为事实源。类型修复不得新增运行时导入、常驻进程、轮询或遥测。
- 远程文件下载必须在请求前检查全部 DNS 解析结果，并将通过检查的地址绑定到实际连接；缺少下载数据时不得继续写入。
- 浏览器动作按判别字段缩小类型后执行；关闭或已销毁的页面不能继续派发动作。

## 静态验收

1. `pnpm exec tsc -p packages/desktop/tsconfig.main.json --noEmit --pretty false` 的诊断按文件与原因归类；修复后与原有 81 条诊断比较。
2. 窗口创建消息的必需字段由 Main 补齐，Host 接收的完整消息类型保持严格。
3. DNS 校验与连接地址绑定、浏览器动作分支、已销毁页面处理保持上述规则。
4. 只运行静态检查，不运行应用、单测、E2E 或构建。

## CI 静态门禁

- `.github/workflows/check.yml` 的 Typecheck job 先运行现有根 `pnpm typecheck`，再在同一 job 运行 Desktop Main 的 `tsc --noEmit`。后一步依赖前一步生成的 shared/services 声明；两步必须顺序执行，不新增桌面制品构建。
- Windows 发布工作流 `.github/workflows/build-desktop-windows.yml` 拆分为两个最小权限 job：
  - `verify`（`ubuntu-latest`，`permissions: contents: read`）：复用与 `check.yml` 逐字符一致的 Linux pnpm store 缓存，跳过安装脚本快速完成 `pnpm typecheck`、Desktop Main `tsc --noEmit` 与 `pnpm lint`，避免长时间 Windows 打包后才暴露静态错误。
  - `build`（`needs: verify`，`windows-latest`，`permissions: contents: write`）：专职 Windows 打包、产物上传与 tag prerelease 发布；不再重复执行上述静态检查。
- CLI bootstrap 的本地 `tsc --noEmit` 虽通过，但它依赖多个 CLI workspace 包的 `dist/*.d.ts`。这些声明不入库，干净的 CI 安装又跳过构建脚本；本次不能把该命令直接作为 PR 门禁。保持 CLI 构建/类型检查策略不变，待建立无产物的依赖解析入口后再加入。
- 三个 workflow 都通过 `jdx/mise-action@v5` 读取根目录 `mise.toml`，固定 Node `24.24.0` 和 pnpm `11.27.1`；这是项目工具链版本。GitHub Action 自身版本要求为：`actions/checkout@v7`、`jdx/mise-action@v5`、`actions/cache/restore@v6`、`actions/cache/save@v6`、`actions/upload-artifact@v7`（均支持 Node 24 runtime）。
- Windows `warm-windows-caches.yml` 与 `build-desktop-windows.yml` 的 `build` job 在 `Checkout` 后执行 fail-open 的 Windows Defender 路径排除（`${{ github.workspace }}`、`$env:TEMP`、`Join-Path $env:LOCALAPPDATA "electron"`），降低临时虚拟机上数万个文件写入、CMake 编译与 asar 拆包重打包的实时扫描开销；无权限时静默跳过，不影响构建正确性。
- pnpm store 的 key 由 runner OS、根 `pnpm-lock.yaml` 哈希与根 `mise.toml` 哈希共同决定。`mise.toml` 组件代表 store 布局版本：pnpm store 按主版本分子目录，若只对 lockfile 取哈希，工具链升级而 lockfile 未变时会得到「精确命中但布局不兼容」的死缓存，且 `cache-hit == 'true'` 会永久跳过保存。三个 workflow 全部 `pnpm-*` key 公式必须逐字符一致。
- Linux store 由 `.github/workflows/check.yml` 的矩阵 job 与 `.github/workflows/build-desktop-windows.yml` 的 `verify` job 共享写入。恢复与保存分开：依赖安装成功后立即保存 store，使后续类型检查失败也不会丢失已下载依赖。并发争用同一 key 时允许一个 job 保存，其他 job 复用已存在条目。
- Windows store 由默认分支上的 `.github/workflows/warm-windows-caches.yml` 独占写入，Windows 发布工作流只恢复、不保存。每个 tag 各存一份 store 会在 tag 作用域堆积同一 key 的重复副本，顶穿仓库 10 GB 上限并挤掉默认分支的有效条目。
- Electron 与 electron-builder 缓存按 runner OS 和桌面依赖恢复，必须同时对齐三处路径配置：
  - workflow `env` 同时设置 `ELECTRON_CACHE: ${{ github.workspace }}/.electron-cache` 与 `electron_config_cache: ${{ github.workspace }}/.electron-cache`（`electron/install.js` 只读取 `electron_config_cache`，不读 `ELECTRON_CACHE`）；
  - `packages/desktop/electron-builder.config.js` 通过 `resolveElectronDownloadCache()` 将该目录透传至 `electronDownload.cache`（`electron-builder` 26+ 走 `@electron/get`，同样不读 `ELECTRON_CACHE`）。
  - 禁止只写 `ELECTRON_CACHE` 导致 `.electron-cache` 为空目录而每次构建重新下载 Electron zip。
  - 预热工作流在 `steps.desktop-build.outcome == 'success'` 后保存；发布工作流保留同样受 `steps.desktop-build.outcome == 'success'` 约束的冷启动降级保存。
- 新增第 3 组轻量 Windows 构建工具缓存 `win-build-tools-Windows-x64-*`：
  - 缓存路径：`packages/desktop/bundled-tools/win32-x64`（2 个 C++ 原生工具与已解包 `native-search` 工具）和 `.npm-cache/zcode-bundled-npm`（由 `ZCODE_BUNDLED_NPM_CACHE_DIR` 指定的随包 npm tarball，置于 `node_modules` 之外以防 `pnpm install` 清理）。
  - key 公式：`win-build-tools-${{ runner.os }}-x64-${{ hashFiles('scripts/build-windows-runtime-host.mjs', 'scripts/windows-runtime-host/**', 'packages/desktop/scripts/build-windows-preinstalled-entry-shim.mjs', 'packages/desktop/native/windows-preinstalled-entry-shim/**', 'scripts/windows-visual-studio.mjs', 'scripts/native-search-tools-config.mjs', 'scripts/prepare-native-search-tools.mjs', 'packages/desktop/scripts/bundled-npm-assets.mjs') }}`。
  - 写入所有权：仅由默认分支上的 `warm-windows-caches.yml` 独占写入；`build-desktop-windows.yml` 只读恢复，不在 tag 作用域保存。
- 打包脚本去重与单次校验契约：
  - `packages/desktop/scripts/bundle.mjs` 仅执行一次 `prepare:runtime-assets`，生产构建固定调用 `pnpm run build:no-runtime-assets`（不再调用包含 `prepare:runtime-assets` 的 `pnpm build`）。
  - `packages/desktop/package.json` 的 `prepare:preinstalled-entry-shim` 必须携带 `--ensure`，与 `prepare:windows-runtime-host --ensure` 一致以复用有效源码哈希的 CMake 产物。
  - `packages/desktop/scripts/prepare-agent-node-bundle.mjs` 调用 `scripts/build-desktop-agent-cli.mjs --cli-only`，成为打包态 9 个官方插件构建（按依赖两波次、Wave 1 并发上限 4）与 staging 的唯一所有者。
  - `bundle.mjs` 末尾已内置执行 `verifyPackagedRuntimeDependencies()`；`warm-windows-caches.yml` 与 `build-desktop-windows.yml` 不再额外追加重复的 `bundle.mjs --verify-only` step。
- GitHub 按 ref 隔离缓存：run 只能读取「自身 ref」与「默认分支」两处条目，不同 tag 之间互不可见，且 tag 触发的 run 会把条目写进隔离作用域（实测 ref 形如 `refs/heads/refs/tags/<tag>`）。共享条目必须位于默认分支（`dev`）才能被任意 tag 读取，该作用域由预热工作流独占。
- 预热工作流的默认分支守卫用 `github.ref_name == github.event.repository.default_branch`，不把分支名写死在 workflow 里。`repository.default_branch` 是 push 与 `workflow_dispatch` 载荷里 `Repository` 的必填字段，因此该判定是确定性的：默认分支上为真，手动选到 tag 或其他分支时为假、job 跳过，不会把条目写进无人复用的作用域。首次运行的 `Cache not found` 是冷缓存提示；已保存的相同 key 可在同一 ref 或默认分支内恢复。
- 预热工作流的 push 触发路径覆盖全部三组缓存 key 的输入文件、`packages/desktop/electron-builder.config.js`、`scripts/prebuilt-binary-extract.mjs` 与工作流自身（含新增的 `scripts/native-search-tools-config.mjs`、`scripts/prepare-native-search-tools.mjs`、`packages/desktop/scripts/bundled-npm-assets.mjs`）。大版本同步（数千文件）时 GitHub 的 path filter 只检查前 3,000 个文件，合并后应手动 dispatch 一次。
- pnpm hoisted 布局下，electron-builder 的 pnpm collector 会把桌面 `dependencies` 里的 `@zcode/*` 工作区 `link:` 包判为缺失。`electron-builder.config.js` 的 `allowMissingDependencies` 因此按桌面 `package.json` 的 `@zcode/*` 依赖动态生成豁免名单；这些包是源码包，由 tsup 打进 `out/` 且被 `files` 排除，第三方生产依赖仍保持 fail-closed。
- Windows 原生构建（runtime host、native-search producer、preinstalled entry shim）的 CMake generator 由 `scripts/windows-visual-studio.mjs` 按 vswhere 返回的 Visual Studio 主版本选择（18 → `Visual Studio 18 2026`，17 → `Visual Studio 17 2022`），不得再硬编码单一 VS 版本。`windows-latest` 已迁移到 Visual Studio 2026；本地 VS 2022 仍可用，显式覆盖使用 `ZCODE_WINDOWS_CMAKE_GENERATOR`。vswhere 缺失或探测失败时回退 VS 2022，保持旧 runner 可用；VS 2026 generator 要求 CMake >= 4.2（runner 为 4.4.5）。
- `scripts/prebuilt-binary-extract.mjs` 在 Windows 上解包 `.zip` 归档时必须通过 `powershell.exe -EncodedCommand` 执行，显式设置 `$ProgressPreference='SilentlyContinue'` 与 `$ErrorActionPreference='Stop'`，并从 `$PSHOME` 显式导入 `Microsoft.PowerShell.Archive.psd1` 后再调用 `Microsoft.PowerShell.Archive\Expand-Archive`，防止从 `pwsh` 继承的 `PSModulePath` 将 PowerShell 7 的 `Microsoft.PowerShell.Archive` 模块加载进 Windows PowerShell 5.1 导致解包失败且静默退出码为 0。

### 缓存作用域与命中验收

```mermaid
sequenceDiagram
    participant Dev as dev push（paths 命中）
    participant Warm as warm-windows-caches.yml (windows-latest)
    participant Cache as Actions cache（refs/heads/dev）
    participant Tag as vX.Y.Z tag / dispatch
    participant Verify as build-desktop-windows.yml / verify (ubuntu-latest)
    participant Build as build-desktop-windows.yml / build (windows-latest)

    Dev->>Warm: 任意缓存 key 输入文件、打包配置或工作流变更
    Warm->>Warm: Windows Defender 路径排除（fail-open）
    Warm->>Cache: restore pnpm-Windows / electron-Windows / win-build-tools-Windows-x64
    Warm->>Warm: pnpm install（electron_config_cache -> .electron-cache）
    Warm->>Cache: save pnpm-Windows（默认分支独占写入）
    Warm->>Warm: bundle:desktop（1× CLI + 并发波次 1× 插件 + --ensure 原生工具 + build:no-runtime-assets + 1× verify）
    Warm->>Cache: save electron-Windows（含真实 Electron zip + builder 工具）
    Warm->>Cache: save win-build-tools-Windows-x64（bundled-tools + .npm-cache/zcode-bundled-npm）

    Tag->>Verify: 触发（contents: read）
    Verify->>Cache: restore/save pnpm-Linux（与 check.yml 同 key）
    Verify->>Verify: pnpm install --ignore-scripts + typecheck + Desktop Main tsc + lint
    Verify-->>Build: needs: verify 通过（contents: write）
    Build->>Build: Windows Defender 路径排除（fail-open）
    Build->>Cache: restore pnpm-Windows（只读）
    Build->>Cache: restore electron-Windows（命中跳过下载；冷启动成功后兜底保存）
    Build->>Cache: restore win-build-tools-Windows-x64（只读）
    Build->>Build: pnpm install + bundle:desktop + upload-artifact@v7 + prerelease
```

- 预热工作流的触发路径包含全部三组缓存 key 的输入文件与工作流自身。包含自身的目的是让它在首次落地或被修改时自动预热一次：否则依赖未变、但缓存尚未建立或已被清空（例如清缓存排障、7 天未访问淘汰）时，只能靠手动 dispatch 才不会让下一个 tag 冷启动。该条目不参与 key 计算，只影响触发。

1. 正路径：预热在默认分支完成后，tag 构建的 `Restore pnpm store`、`Restore Electron and electron-builder caches`、`Restore Windows build tools cache` 均显示 `Cache restored from key:`，`Save pnpm store` / `Save Windows build tools cache` 不存在于 `build` job，且冷启动兜底的 `Save Electron and electron-builder caches` 被跳过。
2. 正路径：预热与发布日志中 `prepare-runtime-assets:prepare:agent-bundle`、`prepare-runtime-assets:prepare:preinstalled-entry-shim`、`bundle:verify-runtime-dependencies` 均只出现 1 次；命中工具缓存的发布构建中 `prepare:preinstalled-entry-shim` 打印 `[preinstalled-entry-shim] ready`、`prepare:native-search` 打印 `[skip]`。
3. 正路径：缓存为空时，向默认分支推送任一缓存 key 输入文件或预热工作流自身的改动，都会自动触发一次预热并把全部 3 组条目写进默认分支作用域。
4. 反路径：key 输入变化（lockfile、`mise.toml`、C++ 工具源码或 `bundled-npm-assets.mjs`）时 tag 构建落后一层，按 `restore-keys` 前缀恢复旧缓存做增量构建；预热工作流随即补齐新 key 条目。
5. 反路径：默认分支条目被 7 天未访问淘汰、或依赖改完立即打 tag 而预热尚未完成时，发布构建冷装一次，仅对 Electron 缓存写一份该 tag 作用域副本供重跑使用；手动 dispatch 预热工作流即回到稳态。
6. 失效判据：`refs/heads/refs/tags/*` 下出现 `pnpm-Windows-*` 或 `win-build-tools-Windows-x64-*` 条目，说明单写者约束被破坏，仓库缓存额度会被重复副本顶穿。

## 本次诊断处理

- 81 条原有 Main 诊断中，窗口初始化消息、公开类型入口、下载地址与数据校验、浏览器动作与页面生命周期、存储 Worker 类型、Chrome helper 进程类型等均可按现有所有者修正；保持现有运行顺序和进程数量。
- ARMS 是远程遥测。当前构建删除 Main 的 ARMS 启动模块与专用共享源文件，不等待 SDK 初始化，也不更新 ARMS 用户身份；其他遥测入口继续由编译期关闭开关约束。
- 实时流的 `taskStreamMirrorableEventSchema` 只校验公共字段并允许额外字段，不能证明解码后的对象满足 `TaskStreamMirrorableEvent` 的全部分支。两个 Host 消息分发调用点沿用既有宽松运行时协议，按用户授权使用有原因的 `@ts-expect-error` 标记这项已知类型债务，不用 `as` 强制断言，也不改变消息内容或校验行为。后续类型契约对齐后，这两个标记必须因变成未使用而被移除；收紧协议时只需覆盖 Desktop 实时流，手机恢复流（`PHONE_REMOTE_DISABLED`）已永久禁用、无需保留兼容。
