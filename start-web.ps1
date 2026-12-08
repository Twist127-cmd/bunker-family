# BUNKER FAMILY — lancement de la démo web (Windows PowerShell)
# Usage :  powershell -ExecutionPolicy Bypass -File .\start-web.ps1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# Node.js absent du PATH ? On le cherche dans les emplacements d'installation habituels.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  foreach ($d in @("$env:LOCALAPPDATA\Programs\nodejs", "$env:ProgramFiles\nodejs", "${env:ProgramFiles(x86)}\nodejs")) {
    if ($d -and (Test-Path -LiteralPath (Join-Path $d 'node.exe'))) { $env:Path = "$d;$env:Path"; break }
  }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js est introuvable. Installez Node.js LTS (https://nodejs.org) puis relancez ce script." -ForegroundColor Red
  exit 1
}
Write-Host "Node.js $(node --version) détecté."

if (-not (Test-Path -LiteralPath 'node_modules')) {
  Write-Host "Installation des dépendances (pngjs, jpeg-js)..."
  npm install
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Première fois : import des fiches V3 + génération des sprites depuis Info/ (100 % local)
if (-not (Test-Path -LiteralPath 'web\generated\portraits.js') -and (Test-Path -LiteralPath 'Info')) {
  Write-Host "Import du casting V3 et génération des sprites (local)..."
  npm run setup
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host ""
Write-Host "Ouvrez http://localhost:5173/ dans votre navigateur (Ctrl+C pour arrêter)." -ForegroundColor Yellow
npm run dev
