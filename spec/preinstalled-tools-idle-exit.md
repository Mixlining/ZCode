# 预装工具子进程空闲自退与按需唤醒

## 背景与目标

`zcode-preinstalled-tools`（Desktop `utilityProcess`）负责本机文档预装工具（Python、qpdf、Pandoc、Poppler、LibreOffice）的下载、校验、安装与入口维护。上游设计中该进程在应用启动后全生命周期常驻，即便所有工具已安装就绪或「自动预装」已关闭也会长期占用一份 Node/UtilityProcess 内存；且进程意外退出时会无条件后台重拉。

本规格收口该子进程的生命周期为「启动完成检查或任务后空闲自退，需要时按需拉起」，同时保持上游核心安装事务、UI 组件、渲染进程 IPC 与磁盘事实源不变，尽量降低合并上游时的冲突面。

## 产品规则

1. **统一 15 秒空闲自退**：
   - 无论是 Desktop 启动时拉起（`autoPrepare: true`），还是用户打开「帮助 → 预装工具」弹窗或发送操作命令按需拉起（`autoPrepare: false`），只要子进程处于完全空闲状态（初始化已完成，无在途或排队的准备任务、无删除任务、无设置写入、无入口写入、无处理中的 IPC 请求），持续满 **15 秒**后主动优雅退出。
   - 空闲倒计时期间若收到新的状态查询或操作命令，立即取消倒计时继续服务；活动全部结束后重新开始 15 秒倒计时。
   - 不使用周期轮询（`setInterval`），只使用单次定时器，进程退出后资源归零。
2. **按需唤醒**：
   - 子进程退出后，已安装的预装工具入口（`<dataRoot>/preinstalled-tools/<release>/bin`）继续有效，Agent 正常调用不受影响。
   - 当主窗口查询状态（`get-state`）或提交命令（`set-auto-install`、`set-agent-enabled`、`sync-entries`、`prepare`、`cancel`、`delete`）时，若当前无活跃子进程，Main 复用已缓存的静态 catalog 配置按需拉起新进程（`autoPrepare: false`，不自动触发批量下载），初始化完成后自动派发该请求。
   - 不改动 `packages/ui` 与 `packages/desktop/src/preload` 的接口和交互逻辑。
3. **启动自动下载失败照常退出**：
   - 启动期自动下载或工具初始化发生失败（如断网、磁盘不足）后，不因此保持进程常驻；同样在空闲满 15 秒后正常退出，Main 不缓存第二份工具状态。
   - 下次打开弹窗按需拉起时，子进程按磁盘真实记录展示状态（未安装成功的工具显示为「未安装」，用户手动点下载时展示实时错误）。
4. **按需唤醒不破坏运行中 Agent 的 `bin/` 入口**：
   - 仅在真正的 App 启动（`appStartup: true`）阶段，沿用「先撤销本工具 `bin/` 入口 → 回收旧版本目录 → 按记录和开关重建入口」的顺序。
   - 中途按需唤醒（`appStartup: false`）不回收旧版本目录，跳过「先撤销入口」步骤，直接按安装记录与已保存开关原地对齐入口（Windows `.exe` shim 哈希一致时跳过拷贝，POSIX 原子替换），避免打开弹窗瞬间制造找不到命令的空窗期。
5. **异常退出与防死循环边界**：
   - **初始化前退出**（如安装包或模块损坏）：保持既有保护，Main 标记为启动失败，不再重拉，等待中及后续查询/操作直接以错误结束，弹窗提示重启应用。
   - **初始化后意外崩溃**（非正常空闲退出）：不再自动后台重拉；Main 结束当次在途请求并清空进程句柄，留待下次用户打开弹窗或重启应用时按需拉起并清理残留 `staging/`。

## 状态所有者、接口与事件顺序

### 唯一所有者

- **磁盘事实**：`tools/<toolId>/installation.json` 与 `setting.json`（`preinstalledToolsAutoInstall`、`preinstalledToolsAgentDisabled`）仍只由预装子进程写入；Main 不缓存工具状态。
- **子进程生命周期**：Desktop Main（`packages/desktop/src/preinstalled-tools/mainBridge.ts`）是进程启停、配置缓存与在途请求队列的唯一所有者。
- **空闲判定**：预装子进程（`packages/desktop/src/preinstalled-tools/process.ts`）综合自身在途消息计数与 `PreinstalledToolsCoordinator.isBusy()`（覆盖 `initialization`、`queue`/`pump`、`preferenceWrite` 与各 `PreinstalledToolOwner` 的 `initialization`、`flight`、`deletion`、`entryWrite`）判定是否空闲。

### 内部协议增量

`packages/shared/src/preinstalled-tools/contract.ts` 的 `preinstalledToolsToMainSchema` 新增一条子进程到 Main 的生命周期消息：

- `{ type: "idle-exit" }`：子进程在空闲 15 秒到期、进入退场（`idleExiting = true`）且即将执行 `dispose()` + `process.exit(0)` 前发送，用于通知 Main 区分正常空闲退场与异常崩溃，并消除退场瞬间的双向 IPC 竞态。

### 事件顺序与竞态边界

```text
[1] 启动检查后空闲退出
Main (app ready) ─► fork(autoPrepare=true) ─► Worker initialize (appStartup=true)
  ─► 若无待下工具或自动下载全部结束 ─► coordinator.isBusy() = false
  ─► 启动 15s 单次定时器 ─► 到期: Worker idleExiting=true ─► 发 {type:"idle-exit"}
  ─► Main 标记 childIdleExiting=true ─► Worker dispose() + exit(0)
  ─► Main exit 回调: 无挂起请求 ─► 清空 child 句柄（零常驻）

[2] 按需唤醒
Renderer 打开弹窗 / 发送命令 ─► IPC ─► Main request()
  ├─ child 不存在 & !startupFailed ─► fork(autoPrepare=false) ─► Worker initialize (appStartup=false, 原地对齐 bin/)
  │                                ─► 发 {type:"initialized"} ─► Main 派发挂起请求 ─► 返回状态并重置 15s 空闲计时
  └─ child 存活 & !childIdleExiting ─► 直接转发请求 ─► Worker 取消旧计时器，完成后重开 15s 计时

[3] 空闲退场瞬间竞态兜底
Worker 发 {type:"idle-exit"} 并进入 idleExiting=true
  ├─ Main 尚未收到 idle-exit 即发出 req1 ─► Worker 见 idleExiting=true 静默忽略（不回 command-error）
  ├─ Main 收到 idle-exit 标记 childIdleExiting=true，后续 req2 直接留在 requests 队列
  └─ Worker exit(0) ─► Main 见 childIdleExiting && requests.size > 0 ─► 立刻 fork(autoPrepare=false) 重放 req1/req2

[4] 异常退出边界
- initialized 前退出 ─► startupFailed=true，reject 所有请求，停止一切重拉（PT-30/31 保持）
- initialized 后非 idle-exit 退出 ─► reject 当次在途请求，清空 child 句柄，不自动后台重拉；下次交互按需拉起
- App 退出 (dispose) ─► clearing/disposing=true，无子进程时 0ms 完成；有子进程时发 dispose（1500ms 兜底强杀）
```

## 上游兼容性与已知差异

- 不修改上游原规格 `docs/preinstalled-tools/README.md`、UI 组件与上游 E2E 用例，以控制后续同步上游时的合并冲突。
- **已知上游 E2E 差异**：`packages/desktop/test/e2e/conversation-session/conversation-session-preinstalled-tools-clear-data.test.ts` 假设工具就绪后 `zcode-preinstalled-tools` 常驻并直接断言 `workerPid` 存在；在本分支启用 15 秒空闲退出后，若该用例在安装就绪 15 秒后才检查 `workerPid`，可能观测到进程已正常退出。本次按分支约定保留该上游文件不改，仅在此记录差异。

## 人工验收步骤

1. **已安装场景启动自退**：本地已安装全部预装工具（或关闭「自动预装」），启动 Desktop。确认主窗口正常打开后等待约 15 秒，在系统任务管理器/进程列表中确认 `zcode-preinstalled-tools` 已自动退出，且日志包含空闲退出记录；在会话中让 Agent 调用 `zcode-python` / `zcode-soffice` 仍可正常工作。
2. **首次下载期间不误退、下完自退**：清空某个工具后开启「自动预装」启动 Desktop。确认下载/解压/运行检查超过 15 秒期间进程保持存活并顺利完成安装；全部工具就绪后约 15 秒进程自动退出。
3. **启动下载失败照常退出**：断网状态下启动有未安装工具的 Desktop，待自动下载失败结束约 15 秒后确认进程正常退出；随后打开「帮助 → 预装工具」弹窗，确认进程被按需拉起并显示「未安装」，手动点下载可见实时网络错误，关弹窗 15 秒后进程再次退出。
4. **按需唤醒与连续操作**：待进程退出后打开「帮助 → 预装工具」弹窗，确认状态正常加载（无报错或永久加载中）；切换某工具的「Agent 使用预装版本」开关、删除或重新下载工具，确认全部操作正常生效；同时在 Agent 执行文档命令期间打开弹窗，确认不会出现入口短暂丢失；关闭弹窗且无活跃任务 15 秒后进程再次退出。
5. **应用退出清理**：分别在「子进程已空闲退出」与「子进程正在下载中」两种状态下退出 Desktop，确认应用均可正常退出且无残留 `zcode-preinstalled-tools` 进程。
