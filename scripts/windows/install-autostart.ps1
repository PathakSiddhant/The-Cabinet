# Makes the Cabinet start with Windows and starts it now.
# Adds one shortcut, "The Cabinet.lnk", to your Startup folder. Nothing else on the system changes.
# Undo with scripts\windows\uninstall-autostart.ps1

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$vbs = Join-Path $PSScriptRoot "start-cabinet.vbs"
$lnk = Join-Path ([Environment]::GetFolderPath("Startup")) "The Cabinet.lnk"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node is not on PATH. Install Node 22.13 or newer first." -ForegroundColor Yellow
  exit 1
}

$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($lnk)
$s.TargetPath = "$env:WINDIR\System32\wscript.exe"
$s.Arguments = "`"$vbs`""
$s.WorkingDirectory = $root
$s.Description = "The Cabinet: your personal AI agents, on http://localhost:4747"
$s.Save()
Write-Host "Added $lnk"

Start-Process -FilePath "$env:WINDIR\System32\wscript.exe" -ArgumentList "`"$vbs`"" -WorkingDirectory $root
Write-Host "Starting the Cabinet. Open http://localhost:4747 in a few seconds."
