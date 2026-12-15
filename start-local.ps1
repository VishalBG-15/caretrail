<#
.SYNOPSIS
  Runs CareTrail on this laptop with no MySQL and no Maven install.

.DESCRIPTION
  Starts the Spring Boot API with the "local" profile (H2 database stored in backend\data)
  and the Vite dev server, each in its own window, then opens the app in your browser.
  Close those two windows (or run stop-local.ps1) to stop CareTrail.

.EXAMPLE
  .\start-local.ps1
  .\start-local.ps1 -ApiPort 8090 -WebPort 5174
  .\start-local.ps1 -ResetData     # wipe backend\data and re-seed the demo cases
#>
param(
    [int]$ApiPort = 8081,
    [int]$WebPort = 5173,
    [switch]$ResetData,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$apiUrl = "http://localhost:$ApiPort"
$webUrl = "http://localhost:$WebPort"

function Write-Step([string]$text) { Write-Host "==> $text" -ForegroundColor Cyan }
function Stop-WithError([string]$text) { Write-Host "ERROR: $text" -ForegroundColor Red; exit 1 }
function Test-PortInUse([int]$port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
function Test-Url([string]$url) {
    try { (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false }
}
function Wait-Url([string]$url, [int]$seconds, [string]$what) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Url $url) { return }
        Start-Sleep -Seconds 2
    }
    Stop-WithError "$what did not start within $seconds seconds. Check its window for errors."
}

Write-Host ''
Write-Host '  CareTrail | ABC General Hospital (local mode)' -ForegroundColor Green
Write-Host ''

# ---- prerequisites -------------------------------------------------------
Write-Step 'Checking prerequisites'
if (-not (Get-Command java -ErrorAction SilentlyContinue)) { Stop-WithError 'Java 17 or newer is required (https://adoptium.net).' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Stop-WithError 'Node.js 18 or newer is required (https://nodejs.org).' }

$apiAlreadyRunning = $false
if (Test-PortInUse $ApiPort) {
    if (Test-Url "$apiUrl/api/catalog/options") {
        $apiAlreadyRunning = $true
        Write-Host "    CareTrail API already running on port $ApiPort, reusing it." -ForegroundColor Yellow
    } else {
        Stop-WithError "Port $ApiPort is used by another program. Re-run with a free port, e.g. .\start-local.ps1 -ApiPort 8090"
    }
}
if (Test-PortInUse $WebPort) {
    Stop-WithError "Port $WebPort is in use. Run .\stop-local.ps1, or re-run with -WebPort 5174"
}

if ($ResetData) {
    if ($apiAlreadyRunning) { Stop-WithError 'Stop the running API first (.\stop-local.ps1) before using -ResetData.' }
    Write-Step 'Resetting local database'
    Remove-Item -Recurse -Force (Join-Path $backend 'data') -ErrorAction SilentlyContinue
}

# ---- frontend dependencies ----------------------------------------------
if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    Write-Step 'Installing frontend packages (first run only)'
    Push-Location $frontend
    try { npm install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { Stop-WithError 'npm install failed.' } }
    finally { Pop-Location }
}

# ---- backend ------------------------------------------------------------
if (-not $apiAlreadyRunning) {
    Write-Step "Starting API on $apiUrl (first run downloads Maven + libraries, allow a few minutes)"
    $apiCommand = @"
`$host.UI.RawUI.WindowTitle = 'CareTrail API :$ApiPort'
`$env:SERVER_PORT = '$ApiPort'
`$env:CORS_ALLOWED_ORIGINS = 'http://localhost:$WebPort,http://127.0.0.1:$WebPort'
Set-Location -LiteralPath '$backend'
Write-Host 'Building the API (packaged jar)...' -ForegroundColor Cyan
.\mvnw.cmd -q -B -DskipTests package
if (`$LASTEXITCODE -ne 0) { Write-Host 'Build failed. Fix the errors above and run start-local again.' -ForegroundColor Red; return }
# Run from a copy of the packaged jar outside target\: an editor or another Maven build (even "clean")
# can then neither break the running server nor be blocked by it.
New-Item -ItemType Directory -Force '.run' | Out-Null
Copy-Item (Join-Path 'target' 'caretrail-backend-1.0.0.jar') (Join-Path '.run' 'caretrail-local.jar') -Force
java -jar (Join-Path '.run' 'caretrail-local.jar') --spring.profiles.active=local
"@
    Start-Process powershell -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $apiCommand) | Out-Null
    Wait-Url "$apiUrl/api/catalog/options" 420 'The API'
    Write-Host "    API is up. Swagger UI: $apiUrl/swagger-ui.html" -ForegroundColor Green
}

# ---- frontend -----------------------------------------------------------
Write-Step "Starting web app on $webUrl"
$webCommand = @"
`$host.UI.RawUI.WindowTitle = 'CareTrail Web :$WebPort'
`$env:VITE_API_BASE_URL = '$apiUrl'
Set-Location -LiteralPath '$frontend'
npm run dev -- --port $WebPort
"@
Start-Process powershell -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $webCommand) | Out-Null
Wait-Url $webUrl 90 'The web app'

Write-Host ''
Write-Host "  CareTrail is running:  $webUrl" -ForegroundColor Green
Write-Host '  Demo logins (password: password123):'
Write-Host '    patient@caretrail.io | doctor@caretrail.io | billing@caretrail.io | insurer@caretrail.io | admin@caretrail.io'
Write-Host '  Stop it with .\stop-local.ps1 or by closing the two CareTrail windows.'
Write-Host ''

if (-not $NoBrowser) { Start-Process $webUrl }
