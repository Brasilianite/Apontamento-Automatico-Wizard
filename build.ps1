# Gera o .zip da extensão para enviar à Chrome Web Store.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$manifest = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'extension\manifest.json') | ConvertFrom-Json
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "apontamento-automatico-$($manifest.version).zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $root 'extension\*') -DestinationPath $zip
Write-Host "Pacote gerado: $zip"
