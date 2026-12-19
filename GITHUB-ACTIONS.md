# GitHub Actions 说明

本仓库的 GitHub Actions 目前有三个工作流：[`.github/workflows/check.yml`](.github/workflows/check.yml) 在每次 push（以及 `pull_request`）时于 Ubuntu runner 上并行跑四项静态检查（`pnpm typecheck`、`pnpm lint`、`pnpm fmt:check`、`pnpm architecture:check`），**不产出任何产物**；[`.github/workflows/build-desktop-windows.yml`](.github/workflows/build-desktop-windows.yml) 用于在 GitHub 托管的 Windows runner 上编译**桌面版（Windows x64，含远程工作区能力）**并产出可安装的 NSIS 安装包；[`.github/workflows/warm-windows-caches.yml`](.github/workflows/warm-windows-caches.yml) 在默认分支上预热构建工作流要用的 Windows 缓存，让每个新 tag 都能命中——下文以构建流为主，缓存的来龙去脉见「Windows 缓存为什么在 `dev` 上预热」。

本仓库此前没有任何 CI 配置（`git ls-files` 里没有 `.github/`，源码注释引用过的 `.gitlab/ci/00-workflow.yml` 与 `scripts/ci/ci-repo-hygiene.mjs` 都不在本仓库内），因此这份工作流是从零新增的，不替代任何既有流水线。

## 触发方式

| 方式     | 行为                                                                                                                                                                                   |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 手动触发 | Actions 页面选择 `Build Desktop (Windows)` → `Run workflow`。不需要填任何参数；选择 tag 时使用 tag 版本，选择分支时使用该分支根 `package.json` 版本。产物作为 workflow artifact 上传。 |
| 推送 tag | `git tag v3.14.0 && git push origin v3.14.0`。tag 必须是稳定版 `vX.Y.Z`；除 artifact 外，还会用该 tag 创建 **prerelease** 并附上安装包与校验和。                                       |

tag 是 tag 构建的产品版本来源。打包时 workflow 将去掉 `v` 前缀后的版本临时写入根 `package.json`，使应用 metadata 与安装包文件名使用 tag 版本；打包结束后恢复原文件，不提交版本改动。手动选择分支时保留该分支根 `package.json` 的版本。

同一 ref 的新运行会取消尚未完成的旧运行（`concurrency`），单次运行上限 90 分钟。

预热工作流 `Warm Windows build caches` 的触发方式：

| 方式         | 行为                                                                                                                                                                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 推送到 `dev` | 修改 `pnpm-lock.yaml`、`mise.toml`、`packages/desktop/package.json`、`packages/desktop/electron-builder.config.js`、Windows C++/native-search/随包 npm 相关脚本或源码，或预热工作流自身时自动运行。其中缓存 key 输入文件变动会补齐对应新缓存；打包配置与原生脚本变动让 warm 同时充当默认分支上的打包链路 canary。 |
| 手动触发     | Actions 页面选择 `Warm Windows build caches` → `Run workflow`，**ref 必须选 `dev`**。缓存被清空过、或依赖改完立即要打 tag 时，用它把默认分支条目补上即可。                                                                                                                                                        |

它只预热缓存并把打包链路在 `dev` 上提前跑通：产物不上传、不写 `.env`、不创建 Release。运行在默认分支以外的 ref（含 tag）上时整个 job 会跳过，以免把缓存写进没人能复用的作用域。

## 产物

- 安装包：`packages/desktop/dist/ZCode-<version>-win-x64.exe`（NSIS，非 oneClick）
- 校验和：`packages/desktop/dist/SHA256SUMS.txt`
- 下载位置：手动触发在 Actions 运行的 Artifacts 区（保留 14 天）；tag 触发同时出现在对应 prerelease 的 Assets 里

产物**未签名**（除非你配置了签名 secret，见下），首次安装会出现 SmartScreen 提示，需要手动选择「仍要运行」。它的 `appId` 与官方发行包相同，因此在同一台机器上会与官方安装共用/覆盖同一份安装目录与数据目录；想让两者共存请参考文末「想改的时候改哪里」。

## 需要在仓库里配置什么（全部可选）

`Settings → Secrets and variables → Actions`：

| 类型     | 名称                              | 作用                                                                                                               |
| -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Secret   | `CSC_LINK`                        | Windows 代码签名证书（base64 的 PFX 或证书路径）。配置后 electron-builder 自动签名；不配置则跳过签名，构建不失败。 |
| Secret   | `CSC_KEY_PASSWORD`                | 上面证书的密码（如需要）。                                                                                         |
| Variable | `ZCODE_BASE_URL`                  | 模型/业务后端地址。留空则用仓库内置默认值。                                                                        |
| Variable | `ZCODE_CDN_BASE_URL`              | 构建期写入 bundle 的 CDN 基址。                                                                                    |
| Variable | `ZCODE_REMOTE_ASSET_CDN_BASE_URL` | **远程工作区**部署到远端主机时下载运行时资产的地址。                                                               |
| Variable | `ZCODE_DEPS_BASE_URL`             | 私有依赖/镜像基址（可选）。                                                                                        |

只有**非空**的 variable 会被写进构建用的 `.env`；四个都留空时，产物使用仓库内置默认端点，与官方发行一致。要覆盖更多端点（例如 `BIGMODEL_API_BASE_URL`、`ZAI_OAUTH_ORIGIN`），在 `.env` 写入那一步的 `$mapping` 里加一行即可。

## 工作流做了什么

`Build Desktop (Windows)` 拆为两个最小权限 job：`verify`（`ubuntu-latest`，`contents: read`）先复用 `check.yml` 的 Linux pnpm 缓存快速完成静态门禁；通过后再进入 `build`（`windows-latest`，`contents: write`）专职打包与发布。

### 1. 前置检查 job（`verify`，`ubuntu-latest`）

| 步骤     | 命令                                                       | 说明                                                                                                  |
| -------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 检出     | `actions/checkout@v7`                                      | 拉取当前 ref 源码。                                                                                   |
| 工具链   | `jdx/mise-action@v5`                                       | 读 `mise.toml` 安装 node `24.24.0` 与 pnpm `11.27.1`。                                                |
| 缓存     | `actions/cache/restore@v6` / `actions/cache/save@v6`       | 复用与 `check.yml` 逐字符一致的 `pnpm-Linux-*` store 缓存。                                           |
| 安装依赖 | `pnpm install --frozen-lockfile --ignore-scripts`          | 静态检查不需要 Electron 二进制与原生编译，跳过安装脚本显著缩短耗时。                                  |
| 门槛     | `pnpm typecheck`、Desktop Main `tsc --noEmit`、`pnpm lint` | 顺序执行根类型检查、Desktop Main 无输出类型检查与仓库 Lint，避免长时间 Windows 打包后才暴露静态错误。 |

### 2. 打包发布 job（`build`，`windows-latest`，`needs: verify`）

| 步骤       | 命令                                                 | 说明                                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 检出       | `actions/checkout@v7`                                | 拉取当前 ref 源码。                                                                                                                                                                                                                                                        |
| Defender   | `Add-MpPreference -ExclusionPath`（fail-open）       | 把本次临时工作区、`$env:TEMP` 与 `%LOCALAPPDATA%\electron` 加入 Windows Defender 排除列表，降低高频磁盘 IO 扫描开销；无权限时仅告警不中断。                                                                                                                                |
| 工具链     | `jdx/mise-action@v5`                                 | 读 `mise.toml` 安装 node `24.24.0` 与 pnpm `11.27.1`（如需供应链加固可把 tag 换成 commit SHA）。                                                                                                                                                                           |
| 缓存       | `actions/cache/restore@v6` / `actions/cache/save@v6` | 恢复 3 组缓存：Windows pnpm store（只读）、Electron + electron-builder（命中跳过；冷启动成功后兜底保存）、Windows 构建工具缓存（只读）。                                                                                                                                   |
| 安装依赖   | `pnpm install --frozen-lockfile`                     | 一次安装即覆盖根 workspace 与 `apps/zcode-cli`；仓库 `patches/*.patch`（见 `pnpm-workspace.yaml` 的 `patchedDependencies`）在此生效。Electron 通过 `electron_config_cache` 落入 `.electron-cache`。                                                                        |
| 端点       | 写 `.env`                                            | 见上一节的 variable 表。                                                                                                                                                                                                                                                   |
| 构建与校验 | `pnpm run bundle:desktop -- --os win --arch x64`     | 唯一入口：内部依次执行 1× `prepare:runtime-assets`（`--cli-only` CLI bundle + 波次并发 1× 官方插件 + `--ensure` 原生工具）→ `build:no-runtime-assets`（`tsup` + `vite build`）→ `electron-builder` → `app.asar` 闭包校验 → 体积审计。不再额外重复跑 `--verify-only` step。 |
| 产物       | `Get-FileHash` + `actions/upload-artifact@v7`        | 生成 `SHA256SUMS.txt` 并上传安装包（保留 14 天）。                                                                                                                                                                                                                         |
| 发布       | `gh release create/upload`                           | 仅 tag 触发：创建 prerelease（`--generate-notes`）或向已存在的 Release 追加资产。                                                                                                                                                                                          |

## 关键环境变量（工作流已设，改动前请先读这里）

| 变量                                       | 取值                                                      | 为什么                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ZCODE_ENV`                                | `production`                                              | 只有 `production` 才得到 `ZCode` 身份与不带 `_TEST` 后缀的产物名；不设会退化为 `ZCode Preview` + `dev.zcode.app.preview`。                                                                                                                                                                             |
| `ZCODE_SKIP_REMOTE_ASSETS`                 | `1`                                                       | 打包后的桌面端**不嵌入** `mock-cdn` 远端资产（`electron-builder` 的 `extraResources` 里没有它）：开发态读仓库里的 `mock-cdn`，生产态统一走 CDN + 本地缓存。跳过可显著缩短构建时间。                                                                                                                    |
| `ZCODE_TARGET_OS` / `ZCODE_TARGET_ARCH`    | `win32` / `x64`                                           | 与 `--os win --arch x64` 一致，供各 prepare 脚本解析目标平台。                                                                                                                                                                                                                                         |
| `ELECTRON_MIRROR`                          | `https://github.com/electron/electron/releases/download/` | Electron 平台二进制从官方 GitHub Releases 下载；npm 包仍由项目 `.npmrc` 指向官方 npm。                                                                                                                                                                                                                 |
| `ELECTRON_CACHE` / `electron_config_cache` | 工作区内的 `.electron-cache`                              | **两个变量必须同时设置并指向同一目录**：`electron/install.js` 只读 `electron_config_cache`，`electron-builder` 26+ 通过 `electron-builder.config.js` 的 `resolveElectronDownloadCache()` 透传 `ELECTRON_CACHE` 到 `electronDownload.cache`。缺一会导致 `.electron-cache` 为空、每次重下 Electron zip。 |
| `ELECTRON_BUILDER_CACHE`                   | 工作区内的 `.electron-builder-cache`                      | 缓存 `nsis` / `winCodeSign` 等 builder 工具包。                                                                                                                                                                                                                                                        |
| `ZCODE_BUNDLED_NPM_CACHE_DIR`              | 工作区内的 `.npm-cache/zcode-bundled-npm`                 | 随包 `npm@12.2.0` tarball 缓存目录；放在 `node_modules` 之外，避免被 `pnpm install` 清理并方便单独缓存。                                                                                                                                                                                               |

## 本地复现同样的产物

```bash
pnpm install --frozen-lockfile
ZCODE_ENV=production ZCODE_SKIP_REMOTE_ASSETS=1 pnpm run bundle:desktop -- --os win --arch x64
node packages/desktop/scripts/bundle.mjs --verify-only --os win --arch x64
```

产出一致落在 `packages/desktop/dist/`。Windows 目标必须在 Windows 宿主上打包（`electron-builder.config.js` 的 `resolveElectronBuilderWindowsTarget` 有宿主断言），这也是工作流跑 `windows-latest` 的原因。

## 已知边界

- **只覆盖 Windows x64**：不产出 macOS/Linux 包，也不做 macOS 签名与公证（仓库的 `notarize: false` 是刻意设置，另需独立签名流程）。
- **Windows runner 使用 Visual Studio 2026**：`windows-latest` 已迁移到 VS 2026（v18）。runtime host 与 native-search producer 的 CMake generator 由 `scripts/windows-visual-studio.mjs` 按 vswhere 自动选择；本地 VS 2022 仍可用，必要时用 `ZCODE_WINDOWS_CMAKE_GENERATOR` 覆盖。
- **远程工作区依赖运行时的 CDN**：安装包不含远端运行时资产，部署到远端主机时按 `ZCODE_REMOTE_ASSET_CDN_BASE_URL` 拉取对应平台的运行时。若你要部署的版本在目标 CDN 上不存在，需要自备分发源（用 `ZCODE_REMOTE_ASSET_CDN_BASE_URL` 覆盖，或先跑 `bootstrap:with-remote` 生成 `mock-cdn` 自行分发）。
- **不覆盖手机/浏览器远控链路**（`server` + `web`）：那是另一条分发通道（`pnpm build:zcode`），本工作流不涉及。
- **远端资产、远端 Node 版本**：`prepare:remote-assets` 会下载各平台 Node 与 node-pty 预编译产物，本次已显式跳过；若将来要出内嵌远端资产的包，去掉 `ZCODE_SKIP_REMOTE_ASSETS` 并预留更长超时。
- **不自动提交版本 bump**：tag 构建只在打包期间临时把 tag 版本写入根 `package.json`，随后恢复原文件；分支手动构建继续使用仓库版本。`.release-it.mjs` 的 `release` 流程与 CI 未打通（release-it 不创建 GitHub Release）。

## Windows 缓存为什么在 `dev` 上预热

GitHub Actions 的缓存按 ref 隔离：一次运行只能读取**自身 ref** 与**默认分支**两处的条目；不同 tag 之间互不可见，而且 tag 触发的运行会把条目写进一个隔离作用域（实测其 ref 形如 `refs/heads/refs/tags/<tag>`）。构建工作流只由 `v*` tag 触发，因此每个新 tag 的首次运行必然两个缓存全 miss——即使 key 与上一个 tag 逐字符相同也读不到，只能各存一份约 800 MB 的重复副本，把仓库 10 GB 的缓存额度顶穿并挤掉默认分支上真正有用的条目。

所以缓存的写入权收归一处：

| 缓存                            | 路径                                                                       | key                                                                                 | 谁写                                                       | tag / 分支构建                                            |
| ------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| pnpm store（Windows）           | `.pnpm-store`                                                              | `pnpm-Windows-${hashFiles('pnpm-lock.yaml')}-${hashFiles('mise.toml')}`             | `warm-windows-caches.yml`（`dev`）                         | 只恢复，不保存                                            |
| Electron + electron-builder     | `.electron-cache`、`.electron-builder-cache`                               | `electron-Windows-${hashFiles('packages/desktop/package.json')}`                    | `warm-windows-caches.yml`（`dev`）                         | 恢复；冷启动成功后兜底保存一份                            |
| Windows 构建工具（~25 MB 轻量） | `packages/desktop/bundled-tools/win32-x64`、`.npm-cache/zcode-bundled-npm` | `win-build-tools-Windows-x64-${hashFiles(<8 个工具/native-search/npm 源码与配置>)}` | `warm-windows-caches.yml`（`dev`）                         | 只恢复，不保存（命中跳过 VS/CMake 编译、解包与 npm 下载） |
| pnpm store（Linux）             | `.pnpm-store`                                                              | `pnpm-Linux-${hashFiles('pnpm-lock.yaml')}-${hashFiles('mise.toml')}`               | `check.yml` 与 `build-desktop-windows.yml` 的 `verify` job | 共享恢复与保存                                            |

key 里的 `mise.toml` 组件代表 pnpm store 的布局版本（store 按 pnpm 主版本分子目录）。若只对 lockfile 取哈希，工具链升级而 lockfile 未变时会得到「精确命中但布局不兼容」的死缓存，且 `cache-hit == 'true'` 会永久跳过保存。三个工作流的这个公式必须逐字符一致。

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
    Warm->>Warm: bundle:desktop（1× CLI + 波次并发 1× 插件 + --ensure 原生工具 + build:no-runtime-assets + 1× verify）
    Warm->>Cache: save electron-Windows（含真实 Electron zip + builder 工具）
    Warm->>Cache: save win-build-tools-Windows-x64（bundled-tools + .npm-cache/zcode-bundled-npm）

    Tag->>Verify: 触发（permissions: contents: read）
    Verify->>Cache: restore/save pnpm-Linux（与 check.yml 同 key）
    Verify->>Verify: pnpm install --ignore-scripts + typecheck + Desktop Main tsc + lint
    Verify-->>Build: needs: verify 通过（permissions: contents: write）
    Build->>Build: Windows Defender 路径排除（fail-open）
    Build->>Cache: restore pnpm-Windows（只读）
    Build->>Cache: restore electron-Windows（命中跳过下载；冷启动成功后兜底保存）
    Build->>Cache: restore win-build-tools-Windows-x64（只读，命中跳过 VS/CMake 编译、解包与 npm 下载）
    Build->>Build: pnpm install + bundle:desktop + upload-artifact@v7 + prerelease
```

命中情况下，发布构建日志中三组恢复步骤均打印 `Cache restored from key: ...`，`prepare:preinstalled-entry-shim` 打印 `[preinstalled-entry-shim] ready`，`prepare:native-search` 打印 `[skip]`，且 `Save Electron and electron-builder caches` 步骤被跳过。若依赖刚改完、预热还没跑完就打了 tag，该次构建会按 `restore-keys` 前缀恢复旧缓存做增量构建，或冷装一次——这是允许的降级路径，手动 dispatch 预热工作流即可回到稳态。

## 故障排查

**构建报 `'pnpm.cmd' is not recognized as an internal or external command`（出现在 `prepare:runtime-assets` 阶段）**

原因：`packages/desktop/scripts/prepare-runtime-assets.mjs` 曾在 win32 上把 pnpm 硬编码成 `pnpm.cmd`，而只有 npm 安装的 pnpm 才提供这个文件；工作流里的 pnpm 来自 mise，PATH 上没有 `pnpm.cmd`，于是子进程一启动就报错。现已改为裸命令名 `pnpm`，由 [`scripts/spawn-command.mjs`](scripts/spawn-command.mjs) 交给 `cmd.exe` 按 `PATHEXT` 解析（npm 布局解析到 `pnpm.cmd`，mise 布局解析到 `pnpm.exe`），与 `bundle.mjs` 等较新脚本的写法一致。

同类残留（本工作流不经过，仅出现在本地 dev / bootstrap / remote-assets 路径）：`scripts/bootstrap.mjs`、`scripts/dev-desktop-env.mjs`、`scripts/dev-desktop-remote-prod.mjs`、`scripts/prepare-prebuilds.mjs`、`scripts/mise-run.mjs`、`packages/desktop/scripts/ensure-local-runtime-assets.mjs` 仍写死 `pnpm.cmd`。若将来在 mise 环境下跑到并报同样的错，用 `grep -rn "pnpm.cmd" scripts packages` 找出来按同一方式改掉即可。

**其他常见情况**

- 安装包能装但系统提示「未知发布者」：未配置签名 secret，配置 `CSC_LINK` / `CSC_KEY_PASSWORD` 后重新运行。
- 缓存导致的怪异失败：到 Settings → Actions → Caches 删掉对应缓存后重跑；pnpm store 缓存的 key 绑定 `pnpm-lock.yaml` 与 `mise.toml`，Electron 缓存的 key 绑定 `packages/desktop/package.json`。删完记得在 `dev` 上手动 dispatch 一次 `Warm Windows build caches`，否则下一个 tag 会冷启动。
- 首次运行超时：无缓存时需要下载 Electron 与 electron-builder 工具包，可把 `timeout-minutes` 提到 120。
- 产物名带 `_TEST` 后缀或 productName 变成 `ZCode Preview`：`ZCODE_ENV` 不是 `production` 了。
- 远程工作区部署时找不到远端运行时：目标 CDN 上没有当前版本的资产，用 `ZCODE_REMOTE_ASSET_CDN_BASE_URL` variable 指向你自己的分发源。

## 想改的时候改哪里

| 想做的事                   | 改哪里                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 加 macOS / Linux 产物      | 在工作流里加 `strategy.matrix`（`macos-latest` / `ubuntu-latest`）并把 `--os`/`--arch` 参数化；macOS 还需按 `ZCODE_ENABLE_MAC_SIGN` 与 `APPLE_SIGNING_IDENTITY` 准备证书。 |
| 与官方安装共存             | 设 `ZCODE_PREVIEW_IDENTITY=1`，产物变成 `ZCode Preview`（appId `dev.zcode.app.preview`）。                                                                                 |
| 让产物带上你自己的默认端点 | 在仓库 Variables 里配置上一节的四个变量。                                                                                                                                  |
| 调门槛                     | 增删 `verify` job 中的 `Typecheck (root)` / `Lint (root)` 步骤，或补上 `pnpm --dir apps/zcode-cli ...` 这类包级检查。                                                      |
| 换 runner 或超时           | 工作流顶部的 `runs-on` / `timeout-minutes`。                                                                                                                               |
| 依赖改完马上要打 tag       | 先在 `dev` 上手动 dispatch 一次 `Warm Windows build caches`，等它成功后再打 tag，否则该 tag 会冷装。                                                                       |
| 调整预热的触发范围         | `warm-windows-caches.yml` 的 `on.push.paths`；必须覆盖三组缓存 key 的全部输入文件（含 8 个 Windows 工具/native-search/npm 脚本与源码）以及工作流自身的自预热开关。         |

## 相关文件

- 检查工作流：[`.github/workflows/check.yml`](.github/workflows/check.yml)
- 构建工作流：[`.github/workflows/build-desktop-windows.yml`](.github/workflows/build-desktop-windows.yml)
- 缓存预热工作流：[`.github/workflows/warm-windows-caches.yml`](.github/workflows/warm-windows-caches.yml)
- 缓存规则与验收：[`spec/desktop-main-static-contracts.md`](spec/desktop-main-static-contracts.md) 的「CI 静态门禁」
- 打包入口：[`packages/desktop/scripts/bundle.mjs`](packages/desktop/scripts/bundle.mjs)
- 打包配置：[`packages/desktop/electron-builder.config.js`](packages/desktop/electron-builder.config.js)
- 运行时资产：[`packages/desktop/scripts/prepare-runtime-assets.mjs`](packages/desktop/scripts/prepare-runtime-assets.mjs)、[`scripts/prepare-prebuilds.mjs`](scripts/prepare-prebuilds.mjs)
- 工具链版本：[`mise.toml`](mise.toml)
- 本地构建说明：[`README.md`](README.md) 的「打包」章节
