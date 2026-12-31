$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BuildConfigPath = Join-Path $ProjectRoot ".output\server\wrangler.json"
$DomainConfigPath = Join-Path $ProjectRoot ".output\server\wrangler-domain.json"

Push-Location $ProjectRoot
try {
  Write-Host "== Build production bundle ==" -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Build failed." }

  if (-not (Test-Path $BuildConfigPath)) { throw "Generated Wrangler config not found: $BuildConfigPath" }

  $imageTransformations = [ordered]@{
    enabled = $true
    allowed_origins = @("pub-45940adc6219422191ad94af234c59de.r2.dev")
  }
  $imagesSettings = [ordered]@{ url_transformations = $imageTransformations }

  $baseConfig = Get-Content $BuildConfigPath -Raw | ConvertFrom-Json
  $baseConfig | Add-Member -NotePropertyName workers_dev -NotePropertyValue $true -Force
  $baseConfig | Add-Member -NotePropertyName preview_urls -NotePropertyValue $true -Force
  $baseConfig | ConvertTo-Json -Depth 30 | Set-Content $BuildConfigPath -Encoding utf8

  Push-Location (Join-Path $ProjectRoot ".output")
  try {
    Write-Host "== Deploy existing workers.dev Worker ==" -ForegroundColor Cyan
    npx wrangler deploy --config server/wrangler.json --name vitrine --keep-vars --profile default
    if ($LASTEXITCODE -ne 0) { throw "Deploy to the existing Worker account failed." }

    $domainConfig = Get-Content "server/wrangler.json" -Raw | ConvertFrom-Json
    $domainConfig | Add-Member -NotePropertyName account_id -NotePropertyValue "0fcc74597b192582e5a935ac7af4df0f" -Force
    $domainConfig | Add-Member -NotePropertyName workers_dev -NotePropertyValue $false -Force
    $domainConfig | Add-Member -NotePropertyName preview_urls -NotePropertyValue $false -Force
    $domainConfig | Add-Member -NotePropertyName images -NotePropertyValue $imagesSettings -Force
    $domainConfig | ConvertTo-Json -Depth 30 | Set-Content "server/wrangler-domain.json" -Encoding utf8

    Write-Host "== Deploy custom-domain Worker ==" -ForegroundColor Cyan
    npx wrangler deploy --config server/wrangler-domain.json --name vitrine --keep-vars --domain vitrinecriativa.link --profile vitrine-domain
    if ($LASTEXITCODE -ne 0) { throw "Deploy to the custom-domain account failed." }
  } finally {
    Pop-Location
  }

  Write-Host "Both production Workers deployed." -ForegroundColor Green

  Write-Host "== Verificação obrigatória de produção ==" -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "verify-production.ps1")
  if ($LASTEXITCODE -ne 0) { throw "Verificação de produção falhou após o deploy." }
  exit 0
} finally {
  Pop-Location
}
