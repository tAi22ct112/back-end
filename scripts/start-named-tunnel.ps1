$ErrorActionPreference = "Stop"

function Get-CloudflaredPath {
  $candidates = @(
    (Join-Path ${env:ProgramFiles(x86)} "cloudflared\cloudflared.exe"),
    "C:\Program Files\Cloudflare\Cloudflared\cloudflared.exe"
  )

  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path $candidate)) {
      return $candidate
    }
  }

  throw "cloudflared.exe was not found. Please install cloudflared."
}

function Read-EnvFileValue {
  param(
    [string]$FilePath,
    [string]$Key
  )

  if (-not (Test-Path $FilePath)) {
    return $null
  }

  foreach ($line in (Get-Content $FilePath)) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith("#")) {
      continue
    }

    $parts = $trimmed.Split("=", 2)
    if ($parts.Count -ne 2) {
      continue
    }

    if ($parts[0].Trim() -ne $Key) {
      continue
    }

    $value = $parts[1].Trim()
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
      return $value.Substring(1, $value.Length - 2).Trim()
    }
    return $value
  }

  return $null
}

$envFile = Join-Path $PSScriptRoot "..\.env.tunnel"
$tunnelToken = $env:CLOUDFLARED_TUNNEL_TOKEN
if ([string]::IsNullOrWhiteSpace($tunnelToken)) {
  $tunnelToken = Read-EnvFileValue -FilePath $envFile -Key "CLOUDFLARED_TUNNEL_TOKEN"
}

$publicUrl = $env:CLOUDFLARED_PUBLIC_URL
if ([string]::IsNullOrWhiteSpace($publicUrl)) {
  $publicUrl = Read-EnvFileValue -FilePath $envFile -Key "CLOUDFLARED_PUBLIC_URL"
}

if ([string]::IsNullOrWhiteSpace($tunnelToken) -or [string]::IsNullOrWhiteSpace($publicUrl)) {
  Write-Error "Missing named tunnel config. Please run:
  npm run tunnel:setup -- -PublicUrl https://api.your-domain.com -TunnelToken <TOKEN>"
  exit 1
}

$cloudflaredPath = Get-CloudflaredPath
Write-Output "Starting named tunnel with fixed URL: $($publicUrl.TrimEnd('/'))"

& $cloudflaredPath --no-autoupdate --protocol http2 tunnel run --token $tunnelToken
