# PowerShell, Windows x64: verify the downloaded dependency before installation.
param([Parameter(Mandatory=$true)][string]$Installer)
$ErrorActionPreference = 'Stop'
try {
    $signature = Get-AuthenticodeSignature -LiteralPath $Installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?i)\bO="?Cloudflare, Inc\.?"?(,|$)') {
        throw 'A assinatura do instalador WARP não é válida ou não pertence à Cloudflare.'
    }
    exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
