# Stops the Cabinet and removes it from Windows startup. Your data folder is not touched.

& (Join-Path $PSScriptRoot "stop-cabinet.ps1")
$lnk = Join-Path ([Environment]::GetFolderPath("Startup")) "The Cabinet.lnk"
if (Test-Path $lnk) {
  Remove-Item $lnk
  Write-Host "Removed $lnk"
} else {
  Write-Host "Autostart was not installed."
}
