> **0.11.1 开发版** · [七轮科研联调、助手断流恢复与 V2.0 逐章验收](../docs/workspace-0.11.1.md)

> **0.11.0 开发版** · [项目导航、助手回执、腾讯会议与 V2.0 验收](../docs/workspace-0.11.0.md)

> **0.10.0 开发分支** · [项目工作区、实验批次、资料链接与逐章验收](../docs/workspace-0.10.0.md)　下方保留此前版本说明。

# Research OS · 开发指南

[首页](../README.md) · [智能体架构](src/assistant/README.md) · [验收矩阵](../验收与能力矩阵.md)

应用在 app 目录中，Windows 打包依赖同级的 licenses 目录。下列命令在 app 目录下执行。

## 开发环境

在 Windows 使用 Visual Studio C++ Build Tools、Windows SDK 和 Edge WebView2，在 macOS 使用 Xcode 命令行工具和系统 WebKit。实测开发环境为 Windows x64、Node 24.14.0、npm 11.9.0、Rust 1.100.1。优先使用与锁文件匹配的工具链。源码包不包含 node_modules、Rust target 或任何研究工作区。

在解压后进入 app 目录。

```sh
npm ci
npm run desktop
```

应用依赖真正的桌面 IPC。仅在浏览器运行 Vite 时不会打开用户数据。界面排查可使用 tests/smoke.py 的独立内存替身。开发时可先将 RESEARCH_OS_HOME 设为一个新建测试目录的绝对路径，配置和工作区分别使用该目录的 Profile 与 Workspace。

```powershell
New-Item -ItemType Directory -Path .test-home -Force
$env:RESEARCH_OS_HOME = (Resolve-Path .test-home).Path
npm.cmd run desktop
```

## 检查与打包

```sh
npm run typecheck
npm test
npm run build
cd src-tauri
cargo fmt --all -- --check
cargo check --workspace --all-targets --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cd ..
```

在 Windows 上使用 `npm run tauri -- build --bundles nsis`。正式交付额外使用 Rust 的 remap-path-prefix 去除开发者主目录。Windows 配置引用的 ../../licenses 必须保留。在 Mac 上用 `rustup target add aarch64-apple-darwin x86_64-apple-darwin` 后执行 `npm run tauri -- build --target universal-apple-darwin --bundles app`。Windows 交叉编译说明见同级 macbuild-src/README.md。发布给其他人之前需要独立完成签名、公证、干净机器安装与平台回归。


## 界面回归

使用 Python 3.11 或更高版本。先运行 npm run build，再用 Playwright 检查本地模拟工作区。

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/settings71.py --models
python tests/replies7.py
python tests/screen7.py
```

界面测试会在应用目录旁的 qa7 写入测试截图。请仅使用虚构数据。历史版本的脚本仍保留在 tests 中，部分脚本依赖旧版按钮或操作流程，当前版本的测试范围见[验收矩阵](../验收与能力矩阵.md)。
