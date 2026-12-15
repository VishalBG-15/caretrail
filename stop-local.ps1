<#
.SYNOPSIS
  Stops the CareTrail API and web app started by start-local.ps1.
#>
param(
    [int]$ApiPort = 8081,
    [int]$WebPort = 5173
)

foreach ($port in @($ApiPort, $WebPort)) {
    $listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if (-not $listeners) {
        Write-Host "Nothing running on port $port."
        continue
    }
    foreach ($procId in ($listeners.OwningProcess | Sort-Object -Unique)) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -notin @('java', 'node')) {
            Write-Host "Port $port belongs to $($proc.ProcessName) (not CareTrail), leaving it alone." -ForegroundColor Yellow
            continue
        }
        Stop-Process -Id $procId -Force -Confirm:$false -ErrorAction SilentlyContinue
        Write-Host "Stopped $($proc.ProcessName) on port $port." -ForegroundColor Green
    }
}
