$ErrorActionPreference = "Stop"

$hiddenRunner = Join-Path $PSScriptRoot "run-start-hidden.vbs"
$weatherRunner = Join-Path $PSScriptRoot "run-weather-hidden.vbs"
$wscriptPath = "$env:WINDIR\System32\wscript.exe"
$startupFolder = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup"
$shortcutPath = Join-Path $startupFolder "SproutLife Autostart.lnk"

if (Test-Path $shortcutPath) {
  Remove-Item $shortcutPath -Force
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $wscriptPath
$shortcut.Arguments = "`"$hiddenRunner`""
$shortcut.WorkingDirectory = Split-Path -Parent $hiddenRunner
$shortcut.Save()

function Remove-TaskIfExists {
  param([string]$TaskName)

  try {
    schtasks /Delete /F /TN $TaskName 2>$null | Out-Null
  } catch {
  }
}

Remove-TaskIfExists "SproutLife Watchdog"
Remove-TaskIfExists "SproutLife Weather Update"
schtasks /Create /F /TN "SproutLife Weather Update" /SC DAILY /ST 06:00 /TR "`"$wscriptPath`" `"$weatherRunner`"" | Out-Null

Write-Output "Startup shortcut created: $shortcutPath"
Write-Output "Scheduled task installed: SproutLife Weather Update"
