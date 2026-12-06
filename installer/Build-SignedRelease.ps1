# Builds the standard Windows release using a code-signing certificate in CurrentUser\My.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9A-Fa-f]{40}$')]
    [string]$CertificateThumbprint,

    [Parameter(Mandatory)]
    [string]$SignToolPath,

    [Parameter(Mandatory)]
    [string]$StagingRoot,

    [string]$InnoCompilerPath = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
)

$ErrorActionPreference = 'Stop'
$certificate = Get-Item -LiteralPath "Cert:\CurrentUser\My\$CertificateThumbprint" -ErrorAction SilentlyContinue
$now = Get-Date
if (!$certificate -or !$certificate.HasPrivateKey -or $certificate.NotBefore -gt $now -or $certificate.NotAfter -le $now -or
    !($certificate.EnhancedKeyUsageList | Where-Object ObjectId -eq '1.3.6.1.5.5.7.3.3')) {
    throw 'Certificado de assinatura de código com chave privada e validade atual não encontrado em CurrentUser\My.'
}

$signTool = (Get-Item -LiteralPath $SignToolPath).FullName
$compiler = (Get-Item -LiteralPath $InnoCompilerPath).FullName
$project = Split-Path -Parent $PSScriptRoot
$stagingParent = (Get-Item -LiteralPath $StagingRoot).FullName
$package = Get-Content -LiteralPath (Join-Path $project 'desktop-pkg\package.json') -Raw | ConvertFrom-Json
$setup = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'SpikerCode-Setup.iss') -Raw
$version = [regex]::Match($setup, '(?m)^#define AppVersion\s+"(\d+\.\d+\.\d+)"').Groups[1].Value
if (!$version -or $version -ne $package.version) { throw 'As versões do instalador e do aplicativo devem coincidir.' }

$filename = "SpikerCode-$version-Setup.exe"
$output = Join-Path $PSScriptRoot "dist\$filename"
if (Test-Path -LiteralPath $output) { throw "O instalador $filename já existe. Use uma nova versão para a distribuição assinada." }

$payloadDirectories = @('desktop-pkg', 'electron', 'deps', 'core', 'themes', 'shortcuts')
foreach ($directory in $payloadDirectories) {
    $source = Join-Path $project $directory
    if ($stagingParent -ieq $source -or $stagingParent.StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) {
        throw 'A pasta temporária deve ficar fora das pastas copiadas para o instalador.'
    }
}
$timestampServer = 'http://timestamp.digicert.com'
$signArgs = @('sign', '/sha1', $CertificateThumbprint, '/fd', 'SHA256', '/tr', $timestampServer, '/td', 'SHA256')
$stage = (New-Item -ItemType Directory -Path (Join-Path $stagingParent ('spikercode-sign-' + [guid]::NewGuid().ToString('N')))).FullName
try {
    foreach ($directory in $payloadDirectories) {
        Copy-Item -LiteralPath (Join-Path $project $directory) -Destination $stage -Recurse
    }

    $stageInstaller = (New-Item -ItemType Directory -Path (Join-Path $stage 'installer')).FullName
    $installerInputs = @('SpikerCode-Setup.iss', 'GUIA.txt', 'TERMOS.txt', 'wizard-sidebar.bmp',
        'wizard-small.bmp', 'proton-vpn.enabled', 'installed-shortcuts')
    foreach ($name in $installerInputs) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $stageInstaller -Recurse
    }

    $files = Get-ChildItem -LiteralPath $stage -Recurse -File -Force |
        Where-Object Extension -In '.exe', '.dll', '.node', '.sys', '.ocx', '.vbs', '.ps1'
    foreach ($file in $files) {
        # Node dependencies may contain macOS and Linux add-ons with the same extension.
        if ($file.Extension -eq '.node') {
            $stream = $file.OpenRead()
            try { $isWindowsBinary = $stream.ReadByte() -eq 0x4D -and $stream.ReadByte() -eq 0x5A }
            finally { $stream.Dispose() }
            if (!$isWindowsBinary) { continue }
        }
        $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
        if ($signature.Status -eq 'Valid') { continue }
        if ($signature.Status -ne 'NotSigned') {
            throw "Assinatura existente inválida em $($file.FullName), status $($signature.Status)."
        }
        & $signTool @signArgs $file.FullName
        if ($LASTEXITCODE -ne 0) { throw "Falha ao assinar $($file.FullName)." }
        $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
        if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate) {
            throw "A assinatura ou o carimbo de tempo não passou na verificação para $($file.FullName)."
        }
    }

    # Inno expands $q to quotes and $f to the quoted path of each generated binary.
    $innoSignCommand = '$q' + $signTool.Replace('$', '$$') + '$q ' + ($signArgs -join ' ') + ' $f'
    & $compiler '/Qp' '/DSpikerSignedBuild=1' "/Sspikercode=$innoSignCommand" (Join-Path $stageInstaller 'SpikerCode-Setup.iss')
    if ($LASTEXITCODE -ne 0) { throw "O Inno Setup falhou com código $LASTEXITCODE." }

    $built = Join-Path $stageInstaller "dist\$filename"
    $signature = Get-AuthenticodeSignature -LiteralPath $built
    if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate) {
        throw 'A assinatura ou o carimbo de tempo do instalador não passou na verificação.'
    }
    [IO.File]::Copy($built, $output)
    $hash = (Get-FileHash -LiteralPath $output -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$output.sha256", "$hash  $filename`n", [Text.Encoding]::ASCII)
    Write-Output $output
} finally {
    $resolvedStage = (Resolve-Path -LiteralPath $stage).Path
    if ((Split-Path -Parent $resolvedStage) -eq $stagingParent -and
        (Split-Path -Leaf $resolvedStage) -match '^spikercode-sign-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolvedStage -Recurse -Force
    }
}
