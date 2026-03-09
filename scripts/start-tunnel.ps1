$cloudflaredPath = Join-Path ${env:ProgramFiles(x86)} "cloudflared\cloudflared.exe"

if (-not (Test-Path $cloudflaredPath)) {
  $cloudflaredPath = "C:\Program Files\Cloudflare\Cloudflared\cloudflared.exe"
}

if (-not (Test-Path $cloudflaredPath)) {
  Write-Error "cloudflared.exe was not found. Please reinstall cloudflared."
  exit 1
}

Write-Output "Starting tunnel with $cloudflaredPath"
& $cloudflaredPath tunnel --url http://localhost:4000 --no-autoupdate
