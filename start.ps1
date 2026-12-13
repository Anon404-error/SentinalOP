$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root ".runtime"
New-Item -ItemType Directory -Force -Path $Runtime | Out-Null

function Require-Command([string]$Name, [string]$Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name was not found. $Hint"
    }
}

function Start-ServiceWindow([string]$Name, [string]$WorkingDirectory, [string]$Command) {
    $pidFile = Join-Path $Runtime "$Name.pid"
    if (Test-Path $pidFile) {
        $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue
        if ($oldPid) {
            $oldProcess = Get-Process -Id ([int]$oldPid) -ErrorAction SilentlyContinue
            if ($oldProcess) {
                Write-Host "$Name terminal is already running (PID $oldPid)." -ForegroundColor Yellow
                return
            }
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
    $fullCommand = "Set-Location -LiteralPath '$WorkingDirectory'; $Command"
    $proc = Start-Process -FilePath "powershell.exe" -ArgumentList @(
        "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $fullCommand
    ) -PassThru
    Set-Content -Path $pidFile -Value $proc.Id
    Write-Host "Started $Name (PID $($proc.Id))." -ForegroundColor Green
}

Write-Host "`n=== SentinelOps local launcher ===" -ForegroundColor Cyan
Require-Command "docker" "Install Docker Desktop and reopen PowerShell."
Require-Command "mvn" "Install Apache Maven and add its bin folder to PATH."
Require-Command "java" "Install a Java JDK (21 or newer) and add it to PATH."
Require-Command "node" "Install Node.js LTS."
Require-Command "npm" "npm is installed with Node.js."

# Start Docker Desktop if it is installed but not already running.
$dockerInfo = docker info 2>$null
if ($LASTEXITCODE -ne 0) {
    $desktop = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
    if (Test-Path $desktop) {
        Write-Host "Starting Docker Desktop..." -ForegroundColor Yellow
        Start-Process -FilePath $desktop | Out-Null
    }
    Write-Host "Waiting for Docker Engine (up to 2 minutes)..." -ForegroundColor Yellow
    $ready = $false
    for ($i = 0; $i -lt 24; $i++) {
        Start-Sleep -Seconds 5
        docker info 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    }
    if (-not $ready) {
        throw "Docker Engine did not start. Open Docker Desktop, wait for Engine running, then run start.bat again."
    }
}

Write-Host "Starting PostgreSQL, Prometheus and Grafana..." -ForegroundColor Cyan
Push-Location $Root
try {
    docker compose up -d postgres prometheus grafana
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed. Check Docker Desktop and docker-compose.yml." }
} finally {
    Pop-Location
}

$Backend = Join-Path $Root "SentinelOps-Backend-main"
$Ai = Join-Path $Root "SentinalOPs-sentinelops-api-mvp"
$Frontend = Join-Path $Root "SentinelOps-Frontend-frontend-upload-main"

if (-not (Test-Path (Join-Path $Backend "pom.xml"))) { throw "Backend folder or pom.xml is missing." }
if (-not (Test-Path (Join-Path $Ai "requirements.txt"))) { throw "Python AI folder or requirements.txt is missing." }
if (-not (Test-Path (Join-Path $Frontend "package.json"))) { throw "Frontend folder or package.json is missing." }

# Prepare the Python environment on first run; reuse it on later runs.
$Venv = Join-Path $Ai "venv"
$VenvPython = Join-Path $Venv "Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Cyan
    if (Get-Command py -ErrorAction SilentlyContinue) {
        py -3.11 -m venv $Venv
        if ($LASTEXITCODE -ne 0) { py -3 -m venv $Venv }
    } else {
        python -m venv $Venv
    }
    if (-not (Test-Path $VenvPython)) { throw "Could not create Python venv. Install Python 3.11+ and retry." }
}
Write-Host "Checking Python packages..." -ForegroundColor Cyan
& $VenvPython -m pip install -r (Join-Path $Ai "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }

# Install frontend packages on first run; npm install is safe to repeat.
if (-not (Test-Path (Join-Path $Frontend "node_modules"))) {
    Write-Host "Installing frontend packages (first run only)..." -ForegroundColor Cyan
    Push-Location $Frontend
    try {
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    } finally {
        Pop-Location
    }
}

Start-ServiceWindow "backend" $Backend "`$env:DB_PASSWORD='postgres'; `$env:JAVA_TOOL_OPTIONS='-Duser.timezone=UTC'; mvn spring-boot:run"
Start-ServiceWindow "python-ai" $Ai "& '$VenvPython' -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001"
Start-ServiceWindow "frontend" $Frontend "npm run dev -- --host 127.0.0.1 --strictPort"

Write-Host "`nSentinelOps is starting. Keep the three service terminals open." -ForegroundColor Green
Write-Host "Dashboard:   http://localhost:5173"
Write-Host "Backend:     http://localhost:8080/actuator/health"
Write-Host "AI API:      http://localhost:8001/docs"
Write-Host "Prometheus:  http://localhost:9090"
Write-Host "Grafana:     http://localhost:3000  (login: admin / admin)"
Write-Host "`nTo stop local services and containers, run stop.bat." -ForegroundColor Yellow

Start-Sleep -Seconds 5
Start-Process "http://localhost:5173"
