param(
  [string]$AppPath = "C:\Users\Admin\Downloads\Disaster-Response-",
  [int]$Port = 8083
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path $AppPath)) {
  throw "App folder not found: $AppPath"
}

& (Join-Path $PSScriptRoot "use-dev-env.ps1") -Quiet

Push-Location $AppPath
try {
  Write-Output "Starting Expo at $AppPath on port $Port ..."
  npm run start -- --port $Port
} finally {
  Pop-Location
}
