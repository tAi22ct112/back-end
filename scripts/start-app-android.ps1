param(
  [string]$AppPath = "C:\Users\Admin\Downloads\Disaster-Response-",
  [int]$Port = 8085
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path $AppPath)) {
  throw "App folder not found: $AppPath"
}

$env:JAVA_HOME = "C:\Program Files\Java\jdk-17"
$prepend = @(
  "$env:JAVA_HOME\bin",
  "C:\Users\Admin\AppData\Local\Android\Sdk\platform-tools",
  "C:\Users\Admin\AppData\Local\Android\Sdk\emulator"
) -join ";"
$env:Path = "$prepend;$env:Path"

Push-Location $AppPath
try {
  npx expo run:android --port $Port
} finally {
  Pop-Location
}
