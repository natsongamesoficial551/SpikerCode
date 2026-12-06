# Builds an installer for the existing Ed25519-signed auto-update channel.
# This path does not apply a Windows Authenticode certificate.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$StagingRoot,
    [Parameter(Mandatory)][string]$OutputDirectory,
    [string]$InnoCompilerPath = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$package = Get-Content -LiteralPath (Join-Path $project 'desktop-pkg\package.json') -Raw | ConvertFrom-Json
$setup = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'SpikerCode-Setup.iss') -Raw
$version = [regex]::Match($setup, '(?m)^#define AppVersion\s+"(\d+\.\d+\.\d+)"').Groups[1].Value
if (!$version -or $version -ne $package.version) { throw 'Versões do aplicativo e instalador diferentes.' }
$stageParent = (Get-Item -LiteralPath $StagingRoot).FullName
$output = (New-Item -ItemType Directory -Path $OutputDirectory -Force).FullName
$filename = "SpikerCode-$version-Setup.exe"
if (Test-Path -LiteralPath (Join-Path $output $filename)) { throw 'O instalador dessa versão já existe.' }
$stage = (New-Item -ItemType Directory -Path (Join-Path $stageParent ('spikercode-update-' + [guid]::NewGuid().ToString('N')))).FullName
foreach ($directory in @('desktop-pkg','electron','deps','core','themes','shortcuts')) {
    $source = Join-Path $project $directory
    if ($stage.StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Pasta de staging dentro do payload.' }
    & robocopy $source (Join-Path $stage $directory) /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP /XF '*.bak' '*.tmp' '*.log' '.env*' '.dev.vars*' '*.test.mjs' 'vpn-state.json' /XD '.git' '__pycache__'
    if ($LASTEXITCODE -gt 7) { throw "Falha na cópia de $directory." }
    Write-Output "Staging: $directory"
}
$stageInstaller = (New-Item -ItemType Directory -Path (Join-Path $stage 'installer')).FullName
foreach ($name in @('SpikerCode-Setup.iss','GUIA.txt','TERMOS.txt','wizard-sidebar.bmp','wizard-small.bmp','proton-vpn.enabled','installed-shortcuts')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $stageInstaller -Recurse
}
$resources = Join-Path $stage 'desktop-pkg\resources'
$gatewayFile = Join-Path $resources 'spiker-gateway.json'
$gateway = Get-Content -LiteralPath $gatewayFile -Raw | ConvertFrom-Json
if ($gateway.model -ne 'spikergateway/auto' -or
    $gateway.providers.spikergateway.settings.baseURL -ne 'https://spikergateway.borgesnatan09.workers.dev/desktop/v1' -or
    $gateway.providers.spikergateway.settings.apiKey -ne 'spikercode-desktop') { throw 'Configuração pública do gateway inválida.' }
# Only the public catalog is distributed. Private and local providers stay in user profiles.
Copy-Item -LiteralPath $gatewayFile -Destination (Join-Path $resources 'spiker-model-catalog.json')
Copy-Item -LiteralPath $gatewayFile -Destination (Join-Path $resources 'opencode.jsonc')
$stagedPackage = Get-Content -LiteralPath (Join-Path $stage 'desktop-pkg\package.json') -Raw | ConvertFrom-Json
if ($stagedPackage.version -ne $version) { throw 'Versão inválida no staging.' }
Write-Output "STAGING_PATH=$stage"
& $InnoCompilerPath '/Qp' "/O$output" (Join-Path $stageInstaller 'SpikerCode-Setup.iss')
if ($LASTEXITCODE -ne 0) { throw "O Inno Setup falhou com código $LASTEXITCODE." }
$installer = Join-Path $output $filename
if (!(Test-Path -LiteralPath $installer)) { throw 'Instalador não encontrado após o build.' }
Write-Output "INSTALLER_PATH=$installer"
Write-Output ('SHA256=' + (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant())
