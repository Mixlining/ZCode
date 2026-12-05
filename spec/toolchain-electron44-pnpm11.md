# Toolchain upgrade: Electron 44 and pnpm 11

## Product rule and ownership

- The repository pins its development Node.js runtime to `24.22.2` and pnpm to the latest available `11.x` patch (`11.27.1`). Root and nested CLI workspace declarations must agree with these pins.
- The Desktop package pins Electron to `44.11.3`; its packaging configuration derives `electronVersion` from that manifest so development, type resolution, and packaging share one runtime owner.
- The root workspace and `apps/zcode-cli` each own a lockfile. The CLI workspace includes its six local dependencies from `../../packages`; regenerate both lockfiles with pnpm 11 after its manifest/configuration migration.
- Each workspace root retains only registry/auth options in its own `.npmrc`; root and CLI registry selection is pinned to official npm so the nested CLI workspace does not fall back to the user registry. Electron and electron-builder platform binaries are separate release artifacts and are downloaded from their official GitHub Releases URLs, not npm registry mirrors. Other remote runtime asset distribution remains outside this toolchain migration.
- pnpm workspace configuration is owned by each `pnpm-workspace.yaml`. `.npmrc` retains only registry/auth configuration. The local machine's globally installed Node.js and pnpm are not part of this change.

## Invariants and migration boundary

- Pin project Node.js in `mise.toml`, `.nvmrc`, and the CLI's `.nvmrc` / `.node-version`; keep the CLI runtime declaration and user-facing version references aligned.
- Pin pnpm in both workspace `packageManager` declarations and `mise.toml`.
- Move `overrides` and `patchedDependencies` out of root `package.json#pnpm` into root `pnpm-workspace.yaml`; move `node-linker=hoisted` out of `.npmrc` into workspace YAML settings for both workspaces.
- Set `minimumReleaseAge: 0` in both project workspace YAML files so fresh releases can install; do not change user-level or machine-wide pnpm configuration.
- Keep GitHub Actions on the same Node and pnpm pins by loading `mise.toml`; cache the root pnpm store from `pnpm-lock.yaml` plus the `mise.toml` pin that selects the store layout, and cache Electron binaries from the Desktop manifest. Windows cache entries are owned by the default-branch warm workflow; the packaging workflow only restores them, per `spec/desktop-main-static-contracts.md`. The Windows packaging workflow downloads Electron and electron-builder binaries directly from their official GitHub Releases base URLs.
- Keep the third-party notice generator aligned with the new workspace-owned `patchedDependencies` declaration.
- Preserve existing root workspace package lists, architecture filters, build approvals, React overrides, patch files, and registry selection. The CLI workspace must also include its referenced local provider, shared, model-option-map, CUA, and formal-proof packages.
- Refresh Node runtime license metadata for the project-pinned Node `24.22.2` and keep generated third-party notices/inventory consistent with the lockfile and installed production graph.
- Refresh dependency license inventory alongside the Electron change; when an upstream package ships only a license identifier, preserve that evidence and record the missing complete license text instead of inventing an upstream notice.
- Do not run global tool upgrades or `mise install`; the migration updates project declarations and project lockfiles only.

## Compatibility boundary

- Electron 44 no longer exposes its clipboard module in renderer processes. Existing renderer clipboard actions must stay on the browser `navigator.clipboard` API; do not add renderer access to Electron clipboard.
- Electron 44 requires macOS 13 or later and publishes only x64/arm64 builds. Keep the repository's existing x64/arm64 platform scope and update any explicit macOS 12 compatibility claim if one exists.
- Electron `44.7.2` through `44.11.3` release notes include no breaking changes, deprecations, or API removals; they add Chromium/V8 patch updates, platform fixes, and the Windows-only `Menu.setHighlightColors()` addition; no additional app behavior is requested by this version bump.

## Electron 42–44 runtime compatibility follow-up

- `desktopNotifications.ts` owns each native task notification and its retained lifetime. Keep the object until activation/close, and release it on Electron's `failed` event as well.
- Electron 42's macOS `UNNotification` backend requires a code-signed app. When native notification display fails, log the failure and release the retained object. Keep the existing fire-and-forget IPC contract; send the task notification sound only after Electron emits `show`.
- The browser renderer uses `navigator.clipboard`. The upstream UI Plugin screenshot action in Main uses Electron 44's asynchronous `clipboard.write` and `ClipboardItem` with an `image/png` Blob; the existing screenshot owner and IPC response await completion. Manually verify copying a captured plugin view on Windows, macOS and Linux after packaging.
- The Linux main window intentionally remains frameless and transparent around the renderer's rounded root surface. Accept Electron 43's native rounded-corner default; keep the update-status window's explicit square-corner choice separate.
- Electron 43's download-folder default is compatible with the embedded browser's `will-download` handler, which uses the actual `DownloadItem` save path. Electron 43's `chrome.scripting` and `dialog.showHiddenFiles` changes have no matching application call sites. The app configures Window Controls Overlay on Windows only; the Linux-specific layout change does not apply.
- Electron 44's client-certificate event, frame-navigation `net.request` restriction, Unity API removal, and dynamic ANGLE-library replacement behavior have no matching application call sites or packaged ANGLE overrides.
- The packaged Desktop main process and `ELECTRON_RUN_AS_NODE` agent use Electron 44's embedded Node `24.22.2`, unchanged from Electron `44.7.2` through `44.11.3`; development scripts and the standalone CLI use the same pinned Node `24.22.2`. The project uses the existing Node 24 API surface with no embedded-versus-development Node divergence to account for.

### Notification delivery and ownership

```mermaid
sequenceDiagram
    participant Main as Desktop Main
    participant OS as Native notification service
    participant Renderer as Origin renderer
    Main->>Main: Retain Notification and register listeners
    Main->>OS: notification.show()
    alt Native display succeeds
        OS-->>Main: show
        Main->>Renderer: TaskNotificationSound
        OS-->>Main: click or close
        Main->>Main: Release retained Notification
    else Native display fails
        OS-->>Main: failed(error)
        Main->>Main: Warn and release retained Notification
    end
```

Acceptance scenarios:

1. On an unsigned macOS build, a task notification failure emits one warning, releases the retained object, and does not play the task notification sound.
2. When a notification is shown, the originating live renderer receives one task notification sound; click still restores/focuses its window, and click/close releases the retained object.
3. On Linux, the main window remains frameless with native rounded corners around the renderer's existing rounded root; the update-status window remains explicitly square-cornered.

## Desktop ASAR repack after the pnpm 11 migration

- Desktop packaging owns the staged `app.asar` rewrite in `afterPack`. Rewrite when runtime modules or the packaged target prebuild are missing. Before packing, the staging tree must contain the target platform's `node-pty/prebuilds/<platform>/pty.node`; its installed `node-pty` package is the source if the extracted archive omitted that directory. Copy the complete target prebuild directory so its runtime helper files stay together.
- Every runtime module required by the final `bundle.mjs` archive check must also be an `afterPack` injection root. In particular, the Desktop manifest's `@babel/runtime` dependency must be copied from the installed package when electron-builder omits it from `app.asar`; a final verifier requirement alone cannot repair the archive.
- The packaged `out/main`, `out/host`, `out/scheduler`, `out/preload`, and `out/preinstalled-tools` JavaScript is the source of truth for external package imports. `afterPack` must inspect literal static imports, re-exports, dynamic imports, and CommonJS `require` calls in those files, then inject missing installed runtime packages and their dependency closure before replacing `app.asar`. Node built-ins and Electron are not package assets. A remaining `@zcode/*` import is a bundling error and must fail instead of copying workspace source into the release package.
- Production build cleanup includes `out/scheduler` and `out/preinstalled-tools` alongside the other Desktop Node outputs, so old chunks cannot be packaged or counted as current external imports.
- `node-pty` remains a native special case: keep its target prebuild in `app.asar.unpacked`. If its package code is missing, restore the installed package without build output or other platform prebuilds; verify both its package metadata and target native file after repacking.
- The final bundle gate must inspect the same packaged JavaScript and verify every discovered external package plus the explicit runtime dependency closure against the final `app.asar`. Report all missing packages in one failure. The common bundle command runs this gate for each target platform; the existing Windows GitHub release workflow also runs an explicit final packaged-import check before uploading the installer. No additional macOS/Linux workflow is introduced.
- Keep the candidate archive and `.unpacked` sidecar as one replacement unit. If the source target prebuild is unavailable, fail with a specific error before replacing the current archive. Preserve the existing native-resource and target-prebuild checks after repacking.
- The package layout may differ between pnpm versions; the archive extraction is not the owner of native assets when the installed target prebuild is available.

```mermaid
sequenceDiagram
    participant Build as Desktop production build
    participant Pack as electron-builder afterPack
    participant Archive as app.asar and unpacked sidecar
    participant Gate as bundle and workflow gate
    Build->>Build: Remove old Node output including scheduler
    Build->>Pack: Emit current main, host, scheduler, preload
    Pack->>Archive: Read imports and restore missing runtime packages
    Pack->>Archive: Replace archive and target native sidecar
    Archive->>Gate: Inspect final imports and dependency closure
    Gate-->>Build: Pass or report all missing package roots
```

Acceptance scenarios:

1. A Windows x64 package whose extracted archive lacks `node-pty/prebuilds/win32-x64` copies that target directory from the installed package, then produces both `app.asar.next` and `app.asar.next.unpacked`.
2. A package whose extracted archive already contains the target prebuild does not replace it from the install tree.
3. A missing prebuild in both the extracted archive and installed package fails before the current `app.asar` and sidecar are replaced.
4. The final package contains only the target platform's node-pty prebuild and passes the existing native-resource policy checks.
5. Missing target native assets trigger the rewrite even when all runtime modules are present.
6. When electron-builder omits `@babel/runtime`, `afterPack` injects its package before the installer is generated, and the final runtime-dependency check finds it in `app.asar`.
7. When the packaged main or preinstalled-tools entry imports `yaml` or `tar` but electron-builder omits that direct dependency, `afterPack` adds it; the final check detects any missing direct external imports from main, host, scheduler, preload, or preinstalled-tools before publication.
8. A missing package source, remaining `@zcode/*` bare import, or missing final package root fails with the complete set of affected imports where available. Built-in modules and `electron` do not require archive entries.
9. A package that has the target `node-pty` native file but lacks the `node-pty` JavaScript package is repaired before replacing `app.asar`; other platform prebuilds stay out of the package.
10. A previous scheduler build's stale chunk is removed before the next production bundle and does not affect packaged import verification.

## Acceptance scenarios

1. A developer entering the repository can select Node `24.22.2` and pnpm `11.27.1` from project pins without changing machine-wide installations.
2. A root workspace install resolves Electron `44.11.3`, and the packaging configuration names that same version.
3. An install in `apps/zcode-cli` resolves every declared local workspace dependency and uses pnpm `11.27.1`, Node `24.22.2`, and its refreshed lockfile.
4. Existing overrides, patches, architecture selection, build approvals, and official npm registry remain effective after moving pnpm settings in both workspace roots.
5. Static validation reports no new type, lint, formatting, or architecture errors. Application launches, package builds, unit tests, and E2E tests are outside this migration's validation boundary.
6. The generated third-party inventory includes the new Electron dependency graph and explicitly records any upstream license material that is incomplete.
7. Both project workspaces resolve without a release-age cutoff while the machine-wide pnpm release-age setting remains unchanged.
8. GitHub Actions selects Node and pnpm from the repository pins, restores caches keyed by the changed root lockfile, the `mise.toml` toolchain pin, and the Desktop Electron manifest, and uses official npm for packages plus the official GitHub Releases for Electron packaging binaries. Windows cache entries are written on the default branch only, so every release tag can read them.
