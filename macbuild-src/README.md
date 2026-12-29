# macOS Universal 2 构建

将本目录与 app 并列放在同一个源码目录内。应用版本和 ZIP 文件名取自 `app/src-tauri/tauri.conf.json`。目标为 Apple Silicon 和 Intel，二进制最低系统版本为 macOS 12.0。前端按 Safari 16 构建，建议在更新过系统 WebKit 的 Mac 上使用。

## 在 Mac 上构建和验收

有 Mac 时优先使用本机 Xcode 命令行工具、Rust 和 Node.js。进入 app 后执行

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run build
npm run tauri -- build --target universal-apple-darwin --bundles app
codesign --verify --strict --deep --verbose=2 "src-tauri/target/universal-apple-darwin/release/bundle/macos/Research OS.app"
```

启动应用，使用临时目录核对授权、中文输入、附件原件哈希、外部修改冲突和备份恢复。对外发行还需在 macOS 上完成 Developer ID 签名、公证及真机验证。

## Windows 交叉编译

测试环境使用 Windows x64、PowerShell 7、Visual Studio C++ 构建工具、Node 24、Python 3.12、Rust 1.100.1、Zig 0.14.1、apple-codesign 0.29.0。Rust 使用 rustup 默认安装目录，工具链附带 ld64.lld。需要在 PATH 中找到 python、rustc 和 npm.cmd。该方式不依赖完整 macOS SDK。

在解压出的干净源码副本内进入本目录，然后执行

```powershell
.\package.ps1 -Prepare
```

首次操作安装两个 rustup target，将 Zig 与 rcodesign 放在脚本目录。下载 rcodesign 后与上游 SHA-256 核对。依赖齐备后可直接运行 .\package.ps1，若前端已经打包可再传 -SkipUI。运行时会创建本地缓存和构建目录。正式 ZIP 位于本目录同级的 outputs，日志及签名校验清单位于 qa。可通过 RESEARCH_OS_OUTPUTS 指向其他交付目录。

build.ps1 调用同一份 Tauri/Rust 工程。maccc.rs 调用 Zig 编译 SQLite 等本地 C 依赖。linker.rs、link.py、runlink.py 与 stubs.py 将 rustc 的 Apple 目标参数传给 ld64.lld，使用 Zig 目录下的 libSystem 文本接口，并从本工程实际导入的符号生成所需系统框架的文本链接声明。未识别的符号会中止构建。Windows 端没有 xcrun，Rust 会提示未找到 MacOSX.sdk。脚本采用明确的系统框架加载路径，最低版本 12.0，链接器的 SDK 兼容版本参数为 14.0。新增原生依赖后需要重新核对系统符号和可用版本。

bundle.py 合并双架构 Mach-O，生成应用包及本地 ad hoc 签名，保留 ZIP 内 Unix 执行权限。它核验两份架构的版本、框架路径、逐页摘要、Info.plist 和图标资源封印、嵌入 JS/CSS 资产名及归档完整性。该校验只覆盖制品结构。Windows 上未运行 macOS 的动态装载、WebKit、系统权限弹窗和 Gatekeeper。请在 Mac 上继续按上述步骤验收。
