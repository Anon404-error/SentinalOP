$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root ".runtime"

Write-Host "`nStopping SentinelOps local processes..." -ForegroundColor Cyan
foreach ($name in @("frontend", "python-ai", "backend")) {
    $pidFile = Join-Path $Runtime "$name.pid"
    if (Test-Path $pidFile) {
        $savedPid = Get-Content $pidFile -ErrorAction SilentlyContinue
        if ($savedPid) {
            & taskkill.exe /PID ([int]$savedPid) /T /F 2>$null | Out-Null
            Write-Host "Stopped $name."
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Stopping Docker containers (database data volume is preserved)..." -ForegroundColor Cyan
Push-Location $Root
try {
    docker compose stop
} finally {
    Pop-Location
}
Write-Host "SentinelOps stopped. PostgreSQL data remains in its Docker volume." -ForegroundColor Green
