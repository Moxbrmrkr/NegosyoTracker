[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$Server = '127.0.0.1',
    [uint16]$Port = 3306,
    [string]$User = 'root',
    [ValidatePattern('^[A-Za-z0-9_]+$')]
    [string]$Database = 'negosyo_tracker',
    [string]$MySqlDumpPath = ''
)

$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
if (-not $MySqlDumpPath) {
    $installed = Join-Path $env:ProgramFiles 'MySQL/MySQL Server 8.0/bin/mysqldump.exe'
    if (Test-Path -LiteralPath $installed) {
        $MySqlDumpPath = $installed
    } else {
        $MySqlDumpPath = (Get-Command mysqldump.exe -ErrorAction Stop).Source
    }
}
if (-not (Test-Path -LiteralPath $MySqlDumpPath -PathType Leaf)) {
    throw 'mysqldump was not found. Specify -MySqlDumpPath with its installed location.'
}
$backupName = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$destination = Join-Path $projectRoot ('backups/mysql-' + $backupName)
if (-not $PSCmdlet.ShouldProcess("$Server`:$Port/$Database", "Create SQL backup and copy application keys into $destination")) {
    return
}
New-Item -ItemType Directory -Path $destination | Out-Null
$dumpPath = Join-Path $destination 'database.sql'
$dumpArguments = @(
    '--no-defaults',
    '--protocol=TCP',
    "--host=$Server",
    "--port=$Port",
    "--user=$User",
    '--password',
    '--single-transaction',
    '--quick',
    '--no-tablespaces',
    '--skip-lock-tables',
    '--skip-add-locks',
    '--set-gtid-purged=OFF',
    '--default-character-set=utf8mb4',
    '--routines',
    '--events',
    '--triggers',
    '--hex-blob',
    "--result-file=$dumpPath",
    $Database
)
Write-Host 'Enter your MySQL password at the mysqldump prompt. It is not saved by this script.'
& $MySqlDumpPath @dumpArguments
if ($LASTEXITCODE -ne 0) {
    throw "MySQL backup failed. The incomplete output is in $destination; do not use it for restoration."
}
if (-not (Test-Path -LiteralPath $dumpPath) -or (Get-Item -LiteralPath $dumpPath).Length -eq 0) {
    throw 'The SQL backup is empty. No successful backup was recorded.'
}
$keys = Join-Path $projectRoot 'Back-End/Negosyo.API/.runtime/keys'
if (Test-Path -LiteralPath $keys) {
    Copy-Item -LiteralPath $keys -Destination (Join-Path $destination 'keys') -Recurse
}
$manifest = @{
    CreatedUtc = [DateTime]::UtcNow.ToString('o')
    Database = $Database
    Host = $Server
    Port = $Port
    SqlSha256 = (Get-FileHash -LiteralPath $dumpPath -Algorithm SHA256).Hash
    KeysIncluded = Test-Path -LiteralPath (Join-Path $destination 'keys')
    RestoreTested = $false
}
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $destination 'manifest.json') -Encoding UTF8
Write-Host "Backup saved to $destination. Keep it private; it contains records, account hashes, and application keys."
Write-Host 'Restore into a separate empty test database before relying on this backup. MySQL server users are not included.'
