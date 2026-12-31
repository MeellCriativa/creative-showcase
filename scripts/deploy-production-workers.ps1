$ErrorActionPreference = "Stop"
$env:WRANGLER_HIDE_BANNER = "true"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BuildConfigPath = Join-Path $ProjectRoot ".output\server\wrangler.json"
$DomainConfigPath = Join-Path $ProjectRoot ".output\server\wrangler-domain.json"

function Get-ActiveWorkerVersion([string]$Profile) {
  $output = npx wrangler deployments list --name vitrine --profile $Profile 2>&1 | Out-String
  $matches = [regex]::Matches($output, '\(100%\)\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')
  if ($matches.Count -eq 0) { return $null }
  return $matches[$matches.Count - 1].Groups[1].Value
}

function Invoke-Rollback([string]$Profile, [string]$VersionId, [string]$Label) {
  if (-not $VersionId) {
    Write-Host "  SEM VERSÃO ANTERIOR para rollback ($Label)" -ForegroundColor Yellow
    return $false
  }
  Write-Host "  Rollback $Label -> $VersionId" -ForegroundColor Yellow
  npx wrangler rollback $VersionId --name vitrine --profile $Profile --yes
  return ($LASTEXITCODE -eq 0)
}

Push-Location $ProjectRoot
try {
  Write-Host "== Capturando versões atuais (para rollback seguro) ==" -ForegroundColor Cyan
  $previousDefault = Get-ActiveWorkerVersion "default"
  $previousDomain = Get-ActiveWorkerVersion "vitrine-domain"
  Write-Host "  workers.dev: $previousDefault | vitrinecriativa.link: $previousDomain" -ForegroundColor DarkGray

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

  $deployFailed = $false
  Push-Location (Join-Path $ProjectRoot ".output")
  try {
    Write-Host "== Deploy existing workers.dev Worker ==" -ForegroundColor Cyan
    npx wrangler deploy --config server/wrangler.json --name vitrine --keep-vars --profile default
    if ($LASTEXITCODE -ne 0) { $deployFailed = $true; throw "Deploy to the existing Worker account failed." }

    $domainConfig = Get-Content "server/wrangler.json" -Raw | ConvertFrom-Json
    $domainConfig | Add-Member -NotePropertyName account_id -NotePropertyValue "0fcc74597b192582e5a935ac7af4df0f" -Force
    $domainConfig | Add-Member -NotePropertyName workers_dev -NotePropertyValue $false -Force
    $domainConfig | Add-Member -NotePropertyName preview_urls -NotePropertyValue $false -Force
    $domainConfig | Add-Member -NotePropertyName images -NotePropertyValue $imagesSettings -Force
    $domainConfig | ConvertTo-Json -Depth 30 | Set-Content "server/wrangler-domain.json" -Encoding utf8

    Write-Host "== Deploy custom-domain Worker ==" -ForegroundColor Cyan
    npx wrangler deploy --config server/wrangler-domain.json --name vitrine --keep-vars --domain vitrinecriativa.link --profile vitrine-domain
    if ($LASTEXITCODE -ne 0) { $deployFailed = $true; throw "Deploy to the custom-domain account failed." }
  } finally {
    Pop-Location
  }

  Write-Host "Both production Workers deployed." -ForegroundColor Green

  Write-Host "== Verificação obrigatória de produção ==" -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "verify-production.ps1")
  if ($LASTEXITCODE -ne 0) {
    $deployFailed = $true
    Write-Host "== Verificação falhou: restaurando última versão boa ==" -ForegroundColor Red
    $okDefault = Invoke-Rollback "default" $previousDefault "workers.dev"
    $okDomain = Invoke-Rollback "vitrine-domain" $previousDomain "vitrinecriativa.link"
    if ($okDefault -and $okDomain) {
      & (Join-Path $PSScriptRoot "verify-production.ps1")
      if ($LASTEXITCODE -eq 0) { Write-Host "Rollback concluído e produção restabelecida." -ForegroundColor Green }
      else { throw "Rollback executado, mas a verificação ainda falhou — intervenção manual necessária." }
    }
    throw "Verificação de produção falhou após o deploy e o rollback não foi completo."
  }
  exit 0
} catch {
  if (-not $deployFailed -and $previousDomain) {
    Write-Host "== Erro antes do deploy: nada foi alterado ==" -ForegroundColor Yellow
  }
  throw
} finally {
  Pop-Location
}
