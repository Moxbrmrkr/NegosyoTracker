[CmdletBinding()]
param([uint16]$Port = 3306, [uint16]$ApiPort = 5092)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$apiRoot = Join-Path $projectRoot 'Back-End/Negosyo.API'
$mysqlBin = Join-Path $env:ProgramFiles 'MySQL/MySQL Server 8.0/bin'
$mysql = Join-Path $mysqlBin 'mysql.exe'
$dump = Join-Path $mysqlBin 'mysqldump.exe'
if (-not (Test-Path -LiteralPath $mysql) -or -not (Test-Path -LiteralPath $dump)) {
    throw 'MySQL 8.0 command-line tools are required.'
}
$probe = New-Object Net.Sockets.TcpClient
try {
    $pending = $probe.ConnectAsync('127.0.0.1', $ApiPort)
    try { [void]$pending.Wait(500) } catch { }
    if ($probe.Connected) { throw "Port $ApiPort is already in use. Choose another -ApiPort." }
} finally { $probe.Dispose() }
Add-Type -AssemblyName System.Data
$settings = Get-Content -LiteralPath (Join-Path $apiRoot '.runtime/mysql.local.json') -Raw | ConvertFrom-Json
$connection = New-Object System.Data.Common.DbConnectionStringBuilder
$connection.set_ConnectionString($settings.ConnectionStrings.Default)
if ($connection.get_Item('Database') -ne 'negosyo_tracker' -or
    $connection.get_Item('Server') -notin @('127.0.0.1', 'localhost')) {
    throw 'This verification is restricted to the local negosyo_tracker database.'
}
$suffix = [guid]::NewGuid().ToString('N')
$testDatabase = 'negosyo_verify_' + $suffix
$testUser = 'nv_' + $suffix.Substring(0, 20)
$testPassword = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$run = Join-Path $apiRoot ('.runtime/verification/' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $suffix.Substring(0, 8))
New-Item -ItemType Directory -Path $run | Out-Null
$environmentNames = @('MYSQL_PWD', 'ASPNETCORE_ENVIRONMENT', 'Database__Provider', 'Database__Initialize',
    'ConnectionStrings__Default', 'Mail__PickupDirectory', 'TEST_ORIGIN', 'TEST_MAIL_DIR', 'PREVIEW_LOGIN_FILE',
    'NUGET_PACKAGES', 'DOTNET_CLI_HOME')
$savedEnvironment = @{}
foreach ($name in $environmentNames) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$serverProcess = $null
$createdDatabase = $false
$createdUser = $false
$administrator = Read-Host 'MySQL administrator username (Enter for root)'
if (-not $administrator) { $administrator = 'root' }
if ($administrator -notmatch '^[A-Za-z0-9_]+$') { throw 'Use an administrator username containing letters, digits or underscores.' }
$securePassword = Read-Host 'MySQL administrator password' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try { $env:MYSQL_PWD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $securePassword.Dispose() }

function Invoke-Sql([string]$sql, [string]$database = '') {
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $mysql
    $start.Arguments = "--no-defaults --protocol=TCP --host=127.0.0.1 --port=$Port --user=$administrator --ssl-mode=REQUIRED --default-character-set=utf8mb4 --batch --skip-column-names"
    if ($database) {
        if ($database -notmatch '^negosyo_verify_[a-f0-9]{32}$') { throw 'Invalid disposable database name.' }
        $start.Arguments += " --database=$database"
    }
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $start
    try {
        [void]$process.Start()
        $outputTask = $process.StandardOutput.ReadToEndAsync()
        $errorTask = $process.StandardError.ReadToEndAsync()
        $bytes = [Text.Encoding]::UTF8.GetBytes($sql)
        $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
        $process.StandardInput.Close()
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) { throw ('MySQL verification command failed: ' + $errorTask.Result) }
        return $outputTask.Result
    } finally { $process.Dispose() }
}
function Save-Dump([string]$database, [string]$path) {
    & $dump '--no-defaults' '--protocol=TCP' '--host=127.0.0.1' "--port=$Port" "--user=$administrator" '--ssl-mode=REQUIRED' `
        '--single-transaction' '--quick' '--no-tablespaces' '--skip-lock-tables' '--skip-add-locks' `
        '--skip-comments' '--order-by-primary' '--hex-blob' '--set-gtid-purged=OFF' '--default-character-set=utf8mb4' `
        "--result-file=$path" $database
    if ($LASTEXITCODE -ne 0) { throw 'SQL backup failed. Verification stopped.' }
}
function Get-Sha256([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
try {
    Write-Host 'A consistent backup will be restored into a disposable database. Live records will not be changed.'
    $backup = Join-Path $run 'backup.sql'
    Save-Dump 'negosyo_tracker' $backup
    [void](Invoke-Sql "CREATE DATABASE $testDatabase CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
    $createdDatabase = $true
    [void](Invoke-Sql ([IO.File]::ReadAllText($backup, [Text.Encoding]::UTF8)) $testDatabase)
    $restored = Join-Path $run 'restored.sql'
    Save-Dump $testDatabase $restored
    if ((Get-Sha256 $backup) -ne (Get-Sha256 $restored)) {
        throw 'Restored database differs from the backup. Keep the verification files for investigation.'
    }
    Write-Host 'PASS full backup restore preserves schema and every dumped record.'
    [void](Invoke-Sql "CREATE USER '$testUser'@'localhost' IDENTIFIED BY '$testPassword';")
    $createdUser = $true
    [void](Invoke-Sql "GRANT SELECT,INSERT,UPDATE,DELETE ON $testDatabase.* TO '$testUser'@'localhost';")

    $build = Join-Path $run 'build'
    $env:NUGET_PACKAGES = Join-Path $projectRoot '.runtime/nuget'
    $env:DOTNET_CLI_HOME = Join-Path $projectRoot '.runtime/dotnet-cli'
    & dotnet build (Join-Path $projectRoot 'NegosyoApp.sln') --no-restore -m:1 "-p:OutputPath=$build/"
    if ($LASTEXITCODE -ne 0) { throw 'Build failed. No application tests were run.' }
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    $env:Database__Provider = 'MySql'
    $env:Database__Initialize = 'false'
    $env:ConnectionStrings__Default = "Server=127.0.0.1;Port=$Port;Database=$testDatabase;User ID=$testUser;Password=$testPassword;SslMode=Required"
    $env:Mail__PickupDirectory = Join-Path $run 'mail'
    $env:TEST_ORIGIN = "http://127.0.0.1:$ApiPort"
    $env:TEST_MAIL_DIR = $env:Mail__PickupDirectory
    $env:PREVIEW_LOGIN_FILE = ''
    # Do not pass administrator credentials to the test application or Node process.
    $adminPassword = $env:MYSQL_PWD
    Remove-Item Env:MYSQL_PWD
    Copy-Item -LiteralPath (Join-Path $apiRoot 'appsettings.json') -Destination (Join-Path $run 'appsettings.json')
    $dll = Join-Path $build 'Negosyo.API.dll'
    $serverProcess = Start-Process -FilePath (Get-Command dotnet).Source -WindowStyle Hidden -PassThru `
        -ArgumentList @(('"' + $dll + '"'), '--contentRoot', ('"' + $run + '"'), '--urls', $env:TEST_ORIGIN) `
        -RedirectStandardOutput (Join-Path $run 'server.log') -RedirectStandardError (Join-Path $run 'server-errors.log')
    $ready = $false
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        if ($serverProcess.HasExited) { throw "Test server exited. Review $run/server-errors.log." }
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri ($env:TEST_ORIGIN + '/api/health') -TimeoutSec 2
            if ($response.StatusCode -eq 200) { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 500 }
    }
    if (-not $ready) { throw 'Disposable test server did not become ready.' }
    & node (Join-Path $PSScriptRoot 'integration.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'MySQL integration checks failed. Preserve the backup and logs.' }
    'PASS MySQL backup restoration and all integration checks.' | Set-Content -LiteralPath (Join-Path $run 'result.txt')
    Write-Host 'PASS MySQL transaction rollback, concurrent collections, tenant isolation, pagination and account security.'
    Write-Host "Private backup and verification logs: $run"
} finally {
    if ($serverProcess -and -not $serverProcess.HasExited) { Stop-Process -Id $serverProcess.Id -Force }
    if ($adminPassword) { $env:MYSQL_PWD = $adminPassword }
    try {
        if ($createdUser) { [void](Invoke-Sql "DROP USER '$testUser'@'localhost';") }
        if ($createdDatabase) {
            if ($testDatabase -notmatch '^negosyo_verify_[a-f0-9]{32}$') { throw 'Refusing to remove an unexpected database.' }
            [void](Invoke-Sql "DROP DATABASE $testDatabase;")
        }
        if ($createdDatabase -and $createdUser) {
            'Disposable test account and database removed; test server stopped.' | Set-Content -LiteralPath (Join-Path $run 'cleanup.txt')
        }
    } finally {
        foreach ($name in $environmentNames) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
        $connection.Clear()
        $testPassword = $null
        $adminPassword = $null
    }
}
