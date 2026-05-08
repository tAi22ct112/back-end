Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")

Push-Location $projectRoot
try {
  & (Join-Path $PSScriptRoot "use-dev-env.ps1") -Quiet

  if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Output "Created .env from .env.example"
  }

  Write-Output "Building backend..."
  npm run build
  if ($LASTEXITCODE -ne 0) {
    throw "npm run build failed."
  }

  Write-Output "Starting backend server..."
  npm run start
  if ($LASTEXITCODE -ne 0) {
    throw "npm run start failed."
  }
} finally {
  Pop-Location
}
