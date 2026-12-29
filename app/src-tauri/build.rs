fn main() {
    let name = match std::env::var("TARGET").unwrap().as_str() {
        "aarch64-apple-darwin" => "macOS-AppleSilicon",
        "x86_64-apple-darwin" => "macOS-Intel",
        "x86_64-pc-windows-msvc" => "Windows-x86_64.exe",
        _ => "unsupported",
    };
    let path = std::path::Path::new("target/meeting").join(name);
    println!("cargo:rerun-if-changed=target/meeting");
    println!("cargo:rustc-check-cfg=cfg(tmeet)");
    if path.is_file() {
        println!("cargo:rustc-cfg=tmeet");
        println!("cargo:rustc-env=TMEET_BIN={}", path.canonicalize().unwrap().display());
    }
    tauri_build::build()
}
