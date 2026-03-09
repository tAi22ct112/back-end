param(
  [Parameter(Mandatory = $true)]
  [string]$PublicUrl,
  [Parameter(Mandatory = $true)]
  [string]$TunnelToken
)

$ErrorActionPreference = "Stop"

function Normalize-Url {
  param([string]$Url)

  $trimmed = $Url.Trim()
  if (-not ($trimmed -match "^https://")) {
    throw "PublicUrl must start with https://"
  }
  return $trimmed.TrimEnd("/")
}

$normalizedPublicUrl = Normalize-Url -Url $PublicUrl
$trimmedToken = $TunnelToken.Trim()
if ([string]::IsNullOrWhiteSpace($trimmedToken)) {
  throw "TunnelToken must not be empty."
}

$targetFile = Join-Path $PSScriptRoot "..\.env.tunnel"
$content = @(
  "CLOUDFLARED_TUNNEL_TOKEN=$trimmedToken"
  "CLOUDFLARED_PUBLIC_URL=$normalizedPublicUrl"
) -join [Environment]::NewLine

Set-Content -Path $targetFile -Value $content -Encoding UTF8

Write-Output "Saved named tunnel config to: $targetFile"
Write-Output "Public URL: $normalizedPublicUrl"
Write-Output "Next step: run npm run tunnel:named"
