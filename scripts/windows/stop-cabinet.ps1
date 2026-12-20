# Stops the running Cabinet (the supervisor and its server). Autostart stays installed.

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$dataDir = if ($env:CABINET_DATA_DIR) { $env:CABINET_DATA_DIR } else { Join-Path $root "data" }
$pidFile = Join-Path $dataDir "runtime\supervisor.pid"

if (-not (Test-Path $pidFile)) {
  Write-Host "The Cabinet is not running."
  exit 0
}
$id = [int](Get-Content $pidFile -Raw)
if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
  # /t takes the server child with it.
  taskkill /pid $id /t /f | Out-Null
  Write-Host "Stopped the Cabinet (supervisor $id)."
} else {
  Write-Host "The Cabinet was not running."
}
Remove-Item $pidFile -ErrorAction SilentlyContinue
