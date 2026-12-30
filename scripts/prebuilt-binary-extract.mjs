import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import process from "node:process";
import { runCommand } from "./spawn-command.mjs";

// Bugfix: Windows GNU tar（Git Bash）会把绝对路径里的盘符冒号（C:）当成远程主机名，
// 反斜杠路径也会被 MSYS 参数转换破坏。tar 参数统一转正斜杠，归档路径优先改用
// 相对 cwd 的形式避开盘符冒号；对 bsdtar 与 Linux/macOS CI 无影响。
function toTarPosixPath(pathValue) {
  return pathValue.replaceAll("\\", "/");
}

function resolveTarArchiveArg(archivePath, cwd) {
  if (process.platform === "win32") {
    try {
      const relativeArchivePath = relative(cwd, archivePath);
      if (relativeArchivePath && !relativeArchivePath.startsWith("..")) {
        return toTarPosixPath(relativeArchivePath);
      }
    } catch {
      // 跨盘符时 relative 会抛错，退回正斜杠绝对路径（bsdtar 可用）。
    }
  }

  return toTarPosixPath(archivePath);
}

function escapePowerShellLiteral(value) {
  // PowerShell 将排版单引号也视为定界符，必须与 ASCII 单引号一样双写，防止路径变成代码。
  if (/[\0\r\n]/u.test(value)) {
    throw new Error("PowerShell path literal cannot contain NUL or newline characters");
  }
  return `'${value.replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`;
}

// Bugfix: GitHub Actions windows-latest 以 PowerShell 7 (pwsh) 启动步骤，pnpm/node 派生
// Windows PowerShell 5.1 (powershell.exe) 时会继承 PowerShell 7 的 PSModulePath。
// PowerShell 7.6+ 的 Microsoft.PowerShell.Archive 在 1162 行调用 .NET Core 才有的 3 参数
// ZipFileExtensions::ExtractToDirectory 重载，在 .NET Framework 4.x 下抛 MethodCountCouldNotFindBest，
// 且默认 $ErrorActionPreference='Continue' 仍返回退出码 0 留下空目录。
// 改用 -EncodedCommand 显式设置 $ErrorActionPreference='Stop'，并从 $PSHOME 加载系统自带
// Microsoft.PowerShell.Archive 模块，彻底隔离继承的 PSModulePath。
export function createWindowsZipExtractArgs(archivePath, extractDir) {
  const script = [
    "$ProgressPreference='SilentlyContinue'",
    "$ErrorActionPreference='Stop'",
    "Import-Module -Name (Join-Path $PSHOME 'Modules\\Microsoft.PowerShell.Archive\\Microsoft.PowerShell.Archive.psd1') -Force -ErrorAction Stop",
    `Microsoft.PowerShell.Archive\\Expand-Archive -LiteralPath ${escapePowerShellLiteral(archivePath)} -DestinationPath ${escapePowerShellLiteral(extractDir)} -Force`,
  ].join("; ");
  return [
    "-NoLogo",
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-EncodedCommand",
    Buffer.from(script, "utf16le").toString("base64"),
  ];
}

// Windows：Git Bash 可能把 GNU tar 前置到 PATH。像 bundled-npm-assets.mjs 这类跨盘解包场景
// （归档在 D: 而临时 cwd 在 C:）会退回带盘符的绝对路径，GNU tar 会把 `D:` 当远程主机。
// 固定解析系统自带 System32\tar.exe（bsdtar），缺失时 fail-fast，与 tarCommand.ts 保持一致。
export function resolveHostTarCommand({
  platform = process.platform,
  systemRoot = process.env.SystemRoot,
  exists = existsSync,
} = {}) {
  if (platform !== "win32") return "tar";
  const system32Tar = join(systemRoot || "C:\\Windows", "System32", "tar.exe");
  if (!exists(system32Tar)) {
    throw new Error(
      `System32 tar.exe missing (${system32Tar}); Windows archive extraction requires the OS-bundled bsdtar`,
    );
  }
  return system32Tar;
}

export function extractPrebuiltArchive({ archivePath, archiveExt, extractDir, cwd }) {
  mkdirSync(extractDir, { recursive: true });
  if (archiveExt === "zip") {
    if (process.platform === "win32") {
      runCommand("powershell.exe", createWindowsZipExtractArgs(archivePath, extractDir));
      return;
    }

    runCommand("unzip", ["-q", archivePath, "-d", extractDir], { cwd });
    return;
  }

  const tarCwd = cwd ?? process.cwd();
  runCommand(
    resolveHostTarCommand(),
    ["-xzf", resolveTarArchiveArg(archivePath, tarCwd), "-C", toTarPosixPath(extractDir)],
    { cwd: tarCwd },
  );
}

export function findPrebuiltBinary(rootDir, binaryName) {
  const entries = readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(rootDir, entry.name);
    if (entry.isDirectory()) {
      const nested = findPrebuiltBinary(fullPath, binaryName);
      if (nested) return nested;
      continue;
    }

    if (entry.isFile() && entry.name === binaryName) return fullPath;
  }

  return undefined;
}

export function assertPrebuiltArchiveSha256(expectedSha256) {
  const normalizedExpectedSha256 = String(expectedSha256 ?? "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/u.test(normalizedExpectedSha256)) {
    throw new Error("missing prebuilt archive SHA-256");
  }
  return normalizedExpectedSha256;
}

export function verifyPrebuiltArchiveSha256(archivePath, expectedSha256) {
  const normalizedExpectedSha256 = assertPrebuiltArchiveSha256(expectedSha256);
  const actualSha256 = createHash("sha256").update(readFileSync(archivePath)).digest("hex");
  if (actualSha256 !== normalizedExpectedSha256) {
    throw new Error(
      `Archive SHA-256 mismatch: expected ${normalizedExpectedSha256}, received ${actualSha256}`,
    );
  }
}

export async function extractPrebuiltBinary({
  archiveExt,
  archivePath,
  archiveSha256,
  binaryName,
  binaryPath,
  cwd,
  targetPlatform,
  validateBinary,
}) {
  verifyPrebuiltArchiveSha256(archivePath, archiveSha256);
  mkdirSync(dirname(binaryPath), { recursive: true });
  mkdirSync(tmpdir(), { recursive: true });
  const tempDir = mkdtempSync(join(tmpdir(), "zcode-prebuilt-binary-"));
  const extractDir = join(tempDir, "extract");

  try {
    extractPrebuiltArchive({ archivePath, archiveExt, extractDir, cwd });
    const extractedBinaryPath = findPrebuiltBinary(extractDir, binaryName);
    if (!extractedBinaryPath) {
      throw new Error(`Failed to locate ${binaryName} in extracted archive`);
    }

    // foreign target 不能靠执行目标文件验真，必须在覆盖正式路径前校验临时产物。
    await validateBinary?.(extractedBinaryPath);
    copyFileSync(extractedBinaryPath, binaryPath);
    if (targetPlatform !== "win32") {
      chmodSync(binaryPath, 0o755);
    }
  } finally {
    // Bugfix: Windows 下解压产物可能被杀毒/索引器或尚未退出的解压子进程短暂持有句柄，
    // rmSync 立即删除会 EPERM，且 finally 里抛出的异常会掩盖真正的解压错误。
    // 带重试删除，失败时仅告警，让原始错误正常抛出。
    try {
      rmSync(tempDir, { force: true, recursive: true, maxRetries: 10, retryDelay: 500 });
    } catch (error) {
      console.warn(`[warn] 清理临时目录失败（可忽略）: ${tempDir}`);
      console.warn(`[warn] ${String(error)}`);
    }
  }
}
