$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$sshTarget = if ($env:FISH_SSH_HOST) { $env:FISH_SSH_HOST } else { 'aifishsort@20.50.255.164' }
$sshKey = if ($env:FISH_SSH_KEY) { $env:FISH_SSH_KEY } else { Join-Path $env:USERPROFILE '.ssh\ZK-VM-LINUX-AIFISHSORT1D_key.pem' }
$sshOptions = @('-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-i', $sshKey)
$backupRoot = Join-Path $projectRoot 'backups'
New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
# Backups contain password hashes and sessions. Restrict access on this Windows PC.
$acl = New-Object System.Security.AccessControl.DirectorySecurity
$acl.SetAccessRuleProtection($true, $false)
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$system = New-Object System.Security.Principal.SecurityIdentifier('S-1-5-18')
foreach ($sid in @($identity, $system)) {
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
    $acl.AddAccessRule($rule)
}
# Use the runtime's ACL API so Windows PowerShell also works when launched from
# PowerShell 7 (the inherited module path can otherwise load the wrong Set-Acl).
if ($PSVersionTable.PSVersion.Major -ge 6) {
    [System.IO.FileSystemAclExtensions]::SetAccessControl([System.IO.DirectoryInfo]::new($backupRoot), $acl)
} else {
    [System.IO.Directory]::SetAccessControl($backupRoot, $acl)
}
$output = & ssh @sshOptions $sshTarget 'cd /home/aifishsort/AI-Fish-Sort && bash ops/backup.sh'
if ($LASTEXITCODE -ne 0) { throw 'Server backup failed.' }
$backupLine = @($output | Where-Object { $_ -match '^Backup: /home/aifishsort/backups/aifishsort-[0-9TZ]+\.sql\.gz$' })
if ($backupLine.Count -ne 1) { throw 'Unexpected backup response.' }
$remotePath = $backupLine[0].Substring(8)
$destination = Join-Path $backupRoot ($remotePath.Split('/')[-1])
& scp @sshOptions ('{0}:{1}' -f $sshTarget, $remotePath) $destination
if ($LASTEXITCODE -ne 0) { throw 'Backup download failed.' }
& scp @sshOptions ('{0}:/home/aifishsort/AI-Fish-Sort/.env' -f $sshTarget) (Join-Path $backupRoot 'server.env')
if ($LASTEXITCODE -ne 0) { throw 'Environment backup download failed.' }
Write-Output "Backup copied outside the Linux VM: $destination"
