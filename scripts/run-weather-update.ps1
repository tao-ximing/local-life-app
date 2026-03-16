$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
  & node --env-file=.env.local scripts/update-weather.mjs
} finally {
  Pop-Location
}
