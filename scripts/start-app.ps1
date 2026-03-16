$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$pgBin = "C:\Users\ttm110\postgresql\bin"
$pgData = Join-Path $projectRoot ".postgres-data"
$pgLog = Join-Path $pgData "server.log"
$pm2 = Join-Path $projectRoot "node_modules\.bin\pm2.cmd"
$ecosystem = Join-Path $projectRoot "ecosystem.config.cjs"
$buildId = Join-Path $projectRoot ".next\BUILD_ID"
$buildWasUpdated = $false

if (-not (Test-Path $pgData)) {
  throw "PostgreSQL data directory not found: $pgData"
}

if (-not (Test-Path $pm2)) {
  throw "PM2 is not installed. Run 'npm install' in $projectRoot first."
}

function Test-PgReady {
  & "$pgBin\pg_isready.exe" -h 127.0.0.1 -p 55432 | Out-Null
  return $LASTEXITCODE -eq 0
}

function Get-LatestProjectWriteTimeUtc {
  $watchTargets = @(
    (Join-Path $projectRoot "app"),
    (Join-Path $projectRoot "components"),
    (Join-Path $projectRoot "lib"),
    (Join-Path $projectRoot "db"),
    (Join-Path $projectRoot "package.json"),
    (Join-Path $projectRoot "package-lock.json"),
    (Join-Path $projectRoot "next.config.ts"),
    (Join-Path $projectRoot "tsconfig.json"),
    (Join-Path $projectRoot "postcss.config.mjs"),
    (Join-Path $projectRoot "ecosystem.config.cjs"),
    (Join-Path $projectRoot ".env.local")
  )

  $latest = [datetime]::MinValue

  foreach ($target in $watchTargets) {
    if (-not (Test-Path $target)) {
      continue
    }

    $item = Get-Item $target

    if ($item.PSIsContainer) {
      $latestInTarget =
        Get-ChildItem -Path $target -Recurse -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1

      if ($latestInTarget -and $latestInTarget.LastWriteTimeUtc -gt $latest) {
        $latest = $latestInTarget.LastWriteTimeUtc
      }
    } elseif ($item.LastWriteTimeUtc -gt $latest) {
      $latest = $item.LastWriteTimeUtc
    }
  }

  return $latest
}

function Invoke-AppBuild {
  Push-Location $projectRoot
  try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
      throw "Next.js build failed."
    }
  } finally {
    Pop-Location
  }
}

if (-not (Test-PgReady)) {
  & "$pgBin\pg_ctl.exe" -D $pgData -l $pgLog -o '"-p 55432"' start | Out-Null

  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 1
    if (Test-PgReady) {
      break
    }
  }
}

if (-not (Test-PgReady)) {
  throw "PostgreSQL did not become ready on 127.0.0.1:55432"
}

$latestProjectWriteTimeUtc = Get-LatestProjectWriteTimeUtc
$buildNeedsRefresh =
  (-not (Test-Path $buildId)) -or
  ((Get-Item $buildId).LastWriteTimeUtc -lt $latestProjectWriteTimeUtc)

if ($buildNeedsRefresh) {
  Invoke-AppBuild
  $buildWasUpdated = $true
}

$apps = @()
try {
  $appsJson = & $pm2 jlist 2>$null
  if ($appsJson) {
    $apps = $appsJson | ConvertFrom-Json
  }
} catch {
  $apps = @()
}

$sproutLife = $apps | Where-Object { $_.name -eq "sprout-life" } | Select-Object -First 1

if (-not $sproutLife) {
  & $pm2 start $ecosystem --only sprout-life | Out-Null
} elseif ($sproutLife.pm2_env.status -ne "online" -or $buildWasUpdated) {
  & $pm2 restart sprout-life --update-env | Out-Null
}

Write-Output "Sprout Life is ensured on http://localhost:3005"
