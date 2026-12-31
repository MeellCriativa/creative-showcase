# Verificação somente leitura de produção: bundle, Worker, R2, Edge Functions e backups.
# Falha (exit 1) se qualquer item crítico estiver fora do ar ou divergente do .env.
$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ProjectRef = "wdcufpvlbisnqtvmbyso"
$Failures = [System.Collections.Generic.List[string]]::new()

function Assert-Ok([bool]$Condition, [string]$Message) {
  if ($Condition) { Write-Host "  OK   $Message" -ForegroundColor Green }
  else {
    Write-Host "  FALHA $Message" -ForegroundColor Red
    $Failures.Add($Message)
  }
}

function Check-Get([string]$Name, [string]$Url) {
  try {
    $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
    Assert-Ok ($r.StatusCode -eq 200) "$Name (HTTP $($r.StatusCode))"
  } catch {
    $code = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { "erro" }
    Assert-Ok $false "$Name (HTTP $code)"
  }
}

function Check-Options([string]$Name, [string]$Url, [bool]$RequireCors = $true) {
  try {
    $r = Invoke-WebRequest -Uri $Url -Method Options -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
    $cors = $r.Headers["Access-Control-Allow-Origin"]
    $ok = $r.StatusCode -eq 200 -and (-not $RequireCors -or $cors -eq "*")
    Assert-Ok $ok "$Name (HTTP $($r.StatusCode), CORS $cors)"
  } catch {
    $code = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { "erro" }
    Assert-Ok $false "$Name (HTTP $code)"
  }
}

Push-Location $ProjectRoot
try {
  Write-Host "== 1. Bundle vs .env (previne chave anon transposta) ==" -ForegroundColor Cyan
  $envText = Get-Content (Join-Path $ProjectRoot ".env") -Raw
  $anon = ([regex]::Match($envText, 'VITE_SUPABASE_PUBLISHABLE_KEY\s*=\s*"([^"]+)"', 'Singleline').Groups[1].Value -replace '\s', '')
  $url = ([regex]::Match($envText, 'VITE_SUPABASE_URL\s*=\s*"([^"]+)"', 'Singleline').Groups[1].Value -replace '\s', '')
  Assert-Ok ($anon.Length -gt 100) "anon key lida do .env sem espaços"
  Assert-Ok ($url -match '^https://') "URL do Supabase lida do .env"

  $assets = Get-ChildItem (Join-Path $ProjectRoot ".output\public\assets") -Filter "*.js" -ErrorAction SilentlyContinue
  $bundleText = ($assets | ForEach-Object { Get-Content $_.FullName -Raw }) -join "`n"
  Assert-Ok ($bundleText.Contains($anon)) "bundle contém exatamente a chave anon do .env"
  Assert-Ok ($bundleText.Contains($url)) "bundle contém exatamente a URL do .env"
  Assert-Ok (-not $bundleText.Contains(".storage.from(")) "bundle não chama Supabase Storage"

  Write-Host "== 2. Worker e domínio ==" -ForegroundColor Cyan
  Check-Get "site" "https://vitrinecriativa.link/"
  Check-Get "auth" "https://vitrinecriativa.link/auth"
  Check-Get "painel" "https://vitrinecriativa.link/painel"
  Check-Get "vitrine publica" "https://vitrinecriativa.link/c/meell-criativa"
  Check-Get "transformacao HEIC" "https://vitrinecriativa.link/cdn-cgi/image/width=400,fit=contain,format=webp,quality=82/https://pub-45940adc6219422191ad94af234c59de.r2.dev/44cac2c8-9286-4d1a-aa7b-664249195a0a/0d55b591-96d8-4ba1-b3b9-493ec1b73f07.heic"

  Write-Host "== 3. R2 e saúde do backend ==" -ForegroundColor Cyan
  Check-Get "imagem R2" "https://pub-45940adc6219422191ad94af234c59de.r2.dev/5b721660-98bc-485b-a5f1-a4c305059937/490e2c9a-8e5c-4732-9489-8b13f60a8c9d.webp"
  Check-Get "saude (DB+R2+secrets)" "https://wdcufpvlbisnqtvmbyso.supabase.co/functions/v1/health?action=health"
  Check-Get "uso do R2" "https://wdcufpvlbisnqtvmbyso.supabase.co/functions/v1/r2-usage?action=usage"

  Write-Host "== 4. Edge Functions críticas ==" -ForegroundColor Cyan
  foreach ($fn in @("r2-storage", "payments", "pix-manual", "digital-delivery", "webhooks-mercadopago", "melhor-envio", "seller-order-notify")) {
    $requireCors = $fn -ne "webhooks-mercadopago" # callback servidor-a-servidor não usa CORS
    Check-Options $fn "https://wdcufpvlbisnqtvmbyso.supabase.co/functions/v1/$fn" $requireCors
  }

  Write-Host "== 5. Backups diários ==" -ForegroundColor Cyan
  $backupsJson = supabase backups list --project-ref $ProjectRef | ConvertFrom-Json
  $latest = $backupsJson.backups | Sort-Object inserted_at -Descending | Select-Object -First 1
  $age = if ($latest) { ((Get-Date) - [DateTime]::Parse($latest.inserted_at)).TotalHours } else { 999 }
  Assert-Ok ($latest -and $latest.status -eq "COMPLETED" -and $age -lt 36) "último backup completo há $([math]::Round($age, 1))h"

  Write-Host ""
  if ($Failures.Count -gt 0) {
    Write-Host "VERIFICAÇÃO FALHOU: $($Failures.Count) item(ns)" -ForegroundColor Red
    $Failures | ForEach-Object { Write-Host " - $_" -ForegroundColor Red }
    exit 1
  }
  Write-Host "PRODUÇÃO OK" -ForegroundColor Green
  exit 0
} finally {
  Pop-Location
}
