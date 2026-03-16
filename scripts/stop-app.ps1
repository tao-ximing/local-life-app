$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$pgBin = "C:\Users\ttm110\postgresql\bin"
$pgData = Join-Path $projectRoot ".postgres-data"
$pm2 = Join-Path $projectRoot "node_modules\.bin\pm2.cmd"

if (Test-Path $pm2) {
  try {
    & $pm2 delete sprout-life | Out-Null
  } catch {
  }
}

try {
  & "$pgBin\pg_ctl.exe" -D $pgData stop | Out-Null
} catch {
}

Write-Output "Sprout Life processes stopped."
