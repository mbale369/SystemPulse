param(
    [string]$Output = "",
    [switch]$SkipNpmCi
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not [System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::Windows)) {
    throw 'Run on native Windows with PowerShell 7.'
}
if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne [System.Runtime.InteropServices.Architecture]::X64) {
    throw 'This qualification targets Windows x64 only.'
}
$Root = Split-Path -Parent $PSScriptRoot
$PreviousBuildJobs = $env:CARGO_BUILD_JOBS
function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}
function Write-Metadata([string]$Manifest, [string]$Destination) {
    $Json = & cargo metadata --locked --format-version 1 --filter-platform x86_64-pc-windows-msvc --manifest-path $Manifest
    if ($LASTEXITCODE -ne 0) { throw 'cargo metadata failed' }
    [IO.File]::WriteAllText($Destination, ($Json -join "`n"), [Text.UTF8Encoding]::new($false))
}
Push-Location $Root
try {
    $env:CARGO_BUILD_JOBS = '2'
    Invoke-Checked -Program 'rustc' -Arguments @('--version')
    $RustDetails = & rustc -vV
    if ($LASTEXITCODE -ne 0 -or -not ($RustDetails -match '^host: x86_64-pc-windows-msvc$')) {
        throw 'An x86_64-pc-windows-msvc host toolchain is required.'
    }
    Invoke-Checked -Program 'node' -Arguments @('--version')
    Invoke-Checked -Program 'cargo' -Arguments @('fmt','--all','--','--check')
    Invoke-Checked -Program 'cargo' -Arguments @('clippy','--workspace','--all-targets','--locked','--','-D','warnings')
    Invoke-Checked -Program 'cargo' -Arguments @('test','--workspace','--locked')
    Invoke-Checked -Program 'cargo' -Arguments @('build','--workspace','--locked')
    Invoke-Checked -Program 'python' -Arguments @('scripts/test-mcp.py')
    Invoke-Checked -Program 'cargo' -Arguments @('build','--release','--locked','-p','systempulse-mcp-server')
    Push-Location apps/desktop
    try {
        if (-not $SkipNpmCi) { Invoke-Checked -Program 'npm' -Arguments @('ci') }
        Invoke-Checked -Program 'npm' -Arguments @('run','check')
        Invoke-Checked -Program 'npm' -Arguments @('test')
        Invoke-Checked -Program 'npm' -Arguments @('run','build')
        Invoke-Checked -Program 'cargo' -Arguments @('fmt','--manifest-path','src-tauri/Cargo.toml','--','--check')
        Invoke-Checked -Program 'cargo' -Arguments @('clippy','--manifest-path','src-tauri/Cargo.toml','--all-targets','--locked','--','-D','warnings')
        Invoke-Checked -Program 'cargo' -Arguments @('test','--locked','--manifest-path','src-tauri/Cargo.toml','--features','custom-protocol')
        # Default is local portable assembly. The installer is made
        # by scripts/build-installer.py. No registry or startup entry is written.
        Invoke-Checked -Program 'npm' -Arguments @('run','tauri','--','build','--no-bundle','--ci','--','--locked')
    } finally { Pop-Location }
    if (-not $Output) { $Output = Join-Path $Root ('artifacts/SystemPulse-windows-x64-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-ffff')) }
    $Output = [IO.Path]::GetFullPath($Output)
    if (Test-Path $Output) { throw 'Output already exists; nothing overwritten.' }
    [IO.Directory]::CreateDirectory((Split-Path -Parent $Output)) | Out-Null
    $HeadlessMetadata = $Output + '-headless-metadata.json'
    $DesktopMetadata = $Output + '-desktop-metadata.json'
    if ((Test-Path $HeadlessMetadata) -or (Test-Path $DesktopMetadata)) { throw 'Metadata output already exists.' }
    Write-Metadata (Join-Path $Root 'Cargo.toml') $HeadlessMetadata
    Write-Metadata (Join-Path $Root 'apps/desktop/src-tauri/Cargo.toml') $DesktopMetadata
    Invoke-Checked -Program 'python' -Arguments @('scripts/package-windows.py','--desktop','apps/desktop/src-tauri/target/release/systempulse-desktop.exe','--mcp','target/release/systempulse-mcp.exe','--output',$Output,'--metadata',$HeadlessMetadata,'--metadata',$DesktopMetadata)
    Invoke-Checked -Program 'python' -Arguments @('scripts/test-mcp.py','--binary',(Join-Path $Output 'systempulse-mcp.exe'))
    Write-Host 'Local assembly complete. Windows 11 GUI/manual qualification remains required.'
} finally {
    $env:CARGO_BUILD_JOBS = $PreviousBuildJobs
    Pop-Location
}
