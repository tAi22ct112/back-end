param(
  [switch]$Quiet
)

$ErrorActionPreference = "Stop"

$jdk17 = "C:\Program Files\Java\jdk-17"
$jdk17Bin = Join-Path $jdk17 "bin"
$pgBin = "C:\Program Files\PostgreSQL\16\bin"
$sdkBase = "C:\Users\Admin\AppData\Local\Android\Sdk"
$adbBin = Join-Path $sdkBase "platform-tools"
$emuBin = Join-Path $sdkBase "emulator"

function Prepend-Path([string]$value) {
  if (-not (Test-Path $value)) { return }
  $parts = $env:Path -split ';'
  if ($parts -notcontains $value) {
    $env:Path = "$value;$env:Path"
  }
}

if (-not (Test-Path $jdk17Bin)) {
  throw "Missing JDK 17 at: $jdk17Bin"
}

$env:JAVA_HOME = $jdk17
Prepend-Path $jdk17Bin
Prepend-Path $pgBin
Prepend-Path $adbBin
Prepend-Path $emuBin

if (-not $Quiet) {
  $oldPreference = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $adbCmd = Get-Command adb -ErrorAction SilentlyContinue
  $emuCmd = Get-Command emulator -ErrorAction SilentlyContinue
  Write-Output "JAVA_HOME=$env:JAVA_HOME"
  Write-Output "java: $((java -version) 2>&1 | Select-Object -First 1)"
  Write-Output "javac: $((javac -version) 2>&1 | Select-Object -First 1)"
  Write-Output "psql: $((psql --version) 2>&1)"
  Write-Output "adb: $(if ($adbCmd) { $adbCmd.Source } else { 'NOT_FOUND' })"
  Write-Output "emulator: $(if ($emuCmd) { $emuCmd.Source } else { 'NOT_FOUND' })"
  $ErrorActionPreference = $oldPreference
}
