# Run in a clean source distribution using PowerShell 7 on Windows x64.
[CmdletBinding()]
param([switch]$Prepare, [switch]$SkipUI)
$ErrorActionPreference='Stop'
$env:Path="$env:USERPROFILE\.cargo\bin;$env:Path"
$tools=$PSScriptRoot
$repo=Split-Path $tools
New-Item -ItemType Directory -Path (Join-Path $repo qa) -Force | Out-Null

function Confirm-BuildStep([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "$step failed, exit code $LASTEXITCODE." }
}

if ($Prepare) {
    rustup target add aarch64-apple-darwin x86_64-apple-darwin
    Confirm-BuildStep 'Rust targets'
    if (!(Test-Path "$tools\ziglang\zig.exe")) {
        python -m pip install --target $tools ziglang==0.14.1
        Confirm-BuildStep 'Zig'
    }
    if (!(Test-Path "$tools\rcodesign")) {
        $archive=Join-Path $tools rcodesign.zip
        $url='https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/apple-codesign-0.29.0-x86_64-pc-windows-msvc.zip'
        Invoke-WebRequest -Uri $url -OutFile $archive
        $digest='54bb500e2da7a8de02fcae0f331d1cac6e6d7173b4281042ff9c528ba3159aaa'
        if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $digest) {throw 'apple-codesign SHA256 mismatch'}
        Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $tools rcodesign)
    }
}
if (!(Test-Path "$tools\ziglang\zig.exe") -or !(Test-Path "$tools\rcodesign")) {
    throw 'Prepare dependencies first. Use package.ps1 -Prepare.'
}
rustc "$tools\maccc.rs" -o "$tools\maccc.exe"
Confirm-BuildStep 'C compiler launcher'
rustc "$tools\linker.rs" -o "$tools\maclink.exe"
Confirm-BuildStep 'Linker launcher'

if (!$SkipUI) {
    Push-Location (Join-Path $repo app)
    try {
        if (!(Test-Path node_modules)) {
            npm.cmd ci
            Confirm-BuildStep 'npm ci'
        }
        npm.cmd run build
        Confirm-BuildStep 'Vite'
    } finally { Pop-Location }
}
foreach ($arch in @('aarch64','x86_64')) {
    & "$tools\build.ps1" $arch
    Confirm-BuildStep "Cargo $arch"
}
python "$tools\bundle.py" --release
Confirm-BuildStep 'Bundle verification'
