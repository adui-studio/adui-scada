import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { win32 } from "node:path";
import process from "node:process";

const DIRECTORY = /^adui-scada-mqtt-[A-Za-z0-9]{6}$/u;
const PUBLISHER = "scada_mqtt_publisher_password";
const GATEWAY = "scada_mqtt_gateway_password";
const SUCCESS = "NTFS_ACL_OK";

// 固定 Windows PowerShell 5.1 程序；仅从标准输入读取操作和路径，不接收口令。
const ACL_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
try {
    [Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
    $action = [Console]::ReadLine()
    $path = [Console]::ReadLine()
    if ($null -ne [Console]::ReadLine()) { throw '输入无效' }
    if ($action -notin @('directory', 'file')) { throw '操作无效' }
    if ($path -notmatch '^[A-Za-z]:\\') { throw '路径无效' }
    $path = [System.IO.Path]::GetFullPath($path)
    $root = [System.IO.Path]::GetPathRoot($path)
    $drive = [System.IO.DriveInfo]::new($root)
    if ($drive.DriveType -ne [System.IO.DriveType]::Fixed -or $drive.DriveFormat -ne 'NTFS') {
        throw '必须使用本机固定 NTFS 卷'
    }
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $system = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
    if ($null -eq $user -or $user.Value -eq $system.Value) { throw '用户身份无效' }
    $sidType = [System.Security.Principal.SecurityIdentifier]
    $full = [System.Security.AccessControl.FileSystemRights]::FullControl
    $allow = [System.Security.AccessControl.AccessControlType]::Allow
    $inherit = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
    $none = [System.Security.AccessControl.PropagationFlags]::None

    function Assert-Acl($acl, [bool]$directory) {
        if ($acl.GetOwner($sidType).Value -ne $user.Value -or
            -not $acl.AreAccessRulesCanonical -or $acl.AreAccessRulesProtected -ne $directory) {
            throw '权限所有者或继承状态无效'
        }
        $raw = [System.Security.AccessControl.RawSecurityDescriptor]::new($acl.GetSecurityDescriptorBinaryForm(), 0)
        $rules = @($acl.GetAccessRules($true, $true, $sidType))
        if ($null -eq $raw.DiscretionaryAcl -or $raw.DiscretionaryAcl.Count -ne 2 -or $rules.Count -ne 2) {
            throw '权限规则数量无效'
        }
        $seen = @{}
        $expectedInheritance = if ($directory) { $inherit } else { [System.Security.AccessControl.InheritanceFlags]::None }
        foreach ($rule in $rules) {
            $sid = $rule.IdentityReference.Value
            if ($sid -notin @($user.Value, $system.Value) -or $seen.ContainsKey($sid) -or
                $rule.AccessControlType -ne $allow -or $rule.FileSystemRights -ne $full -or
                $rule.IsInherited -eq $directory -or $rule.InheritanceFlags -ne $expectedInheritance -or
                $rule.PropagationFlags -ne $none) { throw '权限规则不符合固定契约' }
            $seen[$sid] = $true
        }
    }

    $directoryPath = if ($action -eq 'directory') { $path } else { [System.IO.Path]::GetDirectoryName($path) }
    $dir = [System.IO.DirectoryInfo]::new($directoryPath)
    if ($dir.Name -cnotmatch '^adui-scada-mqtt-[A-Za-z0-9]{6}$') { throw '目录名称无效' }
    for ($parent = $dir; $null -ne $parent; $parent = $parent.Parent) {
        if (-not $parent.Exists -or ($parent.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
            throw '目录路径或重解析点无效'
        }
    }
    if ($action -eq 'directory') {
        if ($dir.GetFileSystemInfos().Length -ne 0) { throw '目录不为空' }
        $acl = [System.Security.AccessControl.DirectorySecurity]::new()
        $acl.SetOwner($user)
        $acl.SetAccessRuleProtection($true, $false)
        foreach ($sid in @($user, $system)) {
            $rule = [System.Security.AccessControl.FileSystemAccessRule]::new($sid, $full, $inherit, $none, $allow)
            $acl.AddAccessRule($rule)
        }
        $dir.SetAccessControl($acl)
        Assert-Acl ($dir.GetAccessControl()) $true
    } else {
        Assert-Acl ($dir.GetAccessControl()) $true
        $file = [System.IO.FileInfo]::new($path)
        if ($file.Name -cnotin @('scada_mqtt_publisher_password', 'scada_mqtt_gateway_password') -or
            -not $file.Exists -or $file.Length -ne 0 -or
            ($file.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { throw '角色文件无效' }
        Assert-Acl ($file.GetAccessControl()) $false
    }
    [Console]::WriteLine('NTFS_ACL_OK')
    exit 0
} catch {
    [Console]::Error.WriteLine('NTFS_ACL_REJECTED')
    exit 1
}
`;

function requireEvidence(condition, message) {
  if (!condition) throw new Error("MQTT NTFS " + message);
}

function validPath(path) {
  return typeof path === "string" && /^[A-Za-z]:\\/u.test(path) && !/[\r\n\0]/u.test(path);
}

/** 固定本机子进程；目录保护和文件核验均在写入口令前执行。 */
export function createWindowsMqttNtfsGuard({
  platform = process.platform,
  systemRoot = process.env.SystemRoot,
  run = spawnSync,
} = {}) {
  requireEvidence(platform === "win32" && validPath(systemRoot), "仅允许 Windows 本机权限探针");
  const executable = win32.join(
    systemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const encoded = Buffer.from(ACL_SCRIPT, "utf16le").toString("base64");
  let directory;
  let stage = "directory";
  const verified = new Set();

  function checked(action, path) {
    let result;
    try {
      result = run(
        executable,
        ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        {
          input: action + "\n" + path + "\n",
          encoding: "utf8",
          env: { SystemRoot: systemRoot, WINDIR: systemRoot },
          windowsHide: true,
          shell: false,
          timeout: 15000,
          maxBuffer: 4096,
        },
      );
    } catch {
      throw new Error("MQTT NTFS 权限子进程未确认完成");
    }
    requireEvidence(
      !result?.error &&
        result?.status === 0 &&
        !result.signal &&
        typeof result.stdout === "string" &&
        result.stdout.trim() === SUCCESS &&
        result.stderr === "",
      "权限子进程未确认完成",
    );
  }

  function protectDirectory(path) {
    requireEvidence(
      !directory && validPath(path) && DIRECTORY.test(win32.basename(path)),
      "目录无效",
    );
    checked("directory", path);
    directory = path;
  }

  function verifyFile(path) {
    requireEvidence(
      directory &&
        validPath(path) &&
        win32.dirname(path) === directory &&
        [PUBLISHER, GATEWAY].includes(win32.basename(path)) &&
        !verified.has(path),
      "角色文件无效",
    );
    stage = win32.basename(path) === PUBLISHER ? "publisher" : "gateway";
    checked("file", path);
    verified.add(path);
  }

  function assertComplete(paths) {
    stage = "complete";
    requireEvidence(
      directory &&
        paths?.publisher === win32.join(directory, PUBLISHER) &&
        paths?.gateway === win32.join(directory, GATEWAY) &&
        verified.size === 2 &&
        verified.has(paths.publisher) &&
        verified.has(paths.gateway),
      "双角色权限证据不完整",
    );
  }

  return Object.freeze({ protectDirectory, verifyFile, assertComplete, getStage: () => stage });
}
