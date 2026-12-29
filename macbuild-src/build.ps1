param([string]$arch="aarch64")
$env:Path="$env:USERPROFILE\.cargo\bin;$PSScriptRoot\ziglang;$PSScriptRoot;$env:Path"
$env:MACOSX_DEPLOYMENT_TARGET="12.0"
$env:CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$env:USERPROFILE=/build" + [char]31 + "--remap-path-prefix=$($env:USERPROFILE.Replace('\','/'))=/build"
$env:ZIG_GLOBAL_CACHE_DIR="$PSScriptRoot\cache"
$env:ZIG_LOCAL_CACHE_DIR="$PSScriptRoot\local"
$env:CC_aarch64_apple_darwin="maccc aarch64"
$env:CC_x86_64_apple_darwin="maccc x86_64"
$env:AR_aarch64_apple_darwin="zig ar"
$env:AR_x86_64_apple_darwin="zig ar"
$env:CARGO_TARGET_AARCH64_APPLE_DARWIN_LINKER="$PSScriptRoot\maclink.exe"
$env:CARGO_TARGET_X86_64_APPLE_DARWIN_LINKER="$PSScriptRoot\maclink.exe"
$env:MAC_LINKER=(Get-ChildItem "$env:USERPROFILE\.rustup\toolchains\*\lib\rustlib\x86_64-pc-windows-msvc\bin\gcc-ld\ld64.lld.exe" | Select-Object -First 1).FullName
Push-Location "$PSScriptRoot\..\app\src-tauri"
cargo build --release --features custom-protocol --locked --target "$arch-apple-darwin" -j 3 *> "../../qa/mac-$arch.log"
$rc=$LASTEXITCODE
Get-Content "../../qa/mac-$arch.log" -Tail 8 | ForEach-Object { $_.Substring(0,[Math]::Min($_.Length,360)) }
Pop-Location
exit $rc
