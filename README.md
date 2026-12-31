<div align="center">
  <img src="app/icon.svg" alt="Research OS" width="76">
  <h1>Research OS</h1>
<p><a href="docs/1.1.0.md"><strong>1.1.0 · 项目排期、文献补全与 Milo 复盘</strong></a></p>
  <p><strong>从读到一篇文献，到复核一张结果表。</strong></p>
  <p>一款面向个人研究者的桌面科研工作台，支持 Windows 和 macOS。</p>
  <p>
    <a href="https://github.com/ForrestGump618/ResearchOS/releases/tag/v1.1.0"><strong>下载 1.1.0</strong></a> ·
    <a href="docs/quick-start.md">跟做示例</a> ·
    <a href="使用与升级.md">使用手册</a> ·
    <a href="app/README.md">开发指南</a> ·
    <a href="LICENSE">MIT</a>
  </p>
</div>

![从右侧对话核对数据和原表](docs/images/chat-0.11.4.png)

打开课题，先看上次更新了什么、哪些结果需要复核、今天有什么安排。选中一条结果，可以继续查看对应的分析运行、数据集和来源记录。文献、笔记和任务也可以从同一课题中打开。

## 1.1.0 新功能

- **项目排期**　结合任务依赖、日历占用和每天可投入的时间，查看预计完成日。调整期限前可预览并保留最初约定。
- **文献与记录**　从截图、DOI 或 PMID 补全题录。并排看原文和笔记，在实验或会议正文中引用带版本的方法。
- **Milo**　跨会话跟进进度，按周复盘。两周计划可以逐条排入日历，日程保留所属任务。

[使用说明](docs/1.1.0.md) · [88 项验收记录](docs/checks-1.1.0.md)

## 从已有目录接手课题

在「数据」的更多菜单中点「从目录建项目」，或者打开原来的右侧助手，从「＋」关联项目目录。文件用途显示在右侧，点击文字即可更正。选中文件后，直接在原输入框描述想完成的任务。

- 目录原件按位置和指纹登记。快速刷新适合日常查看，完整验算用于核查内容是否变化。
- 助手可以生成编辑、移动、新建文件的建议，先看差异再应用。更多菜单保留最近一次撤回。
- Python 代码经审阅后在输入副本上运行，具有当前账户权限。分析结果保留输入、代码、日志和输出资料。
- 从「数据 → 分析结果」接收自己或其他智能体的交付。资料登记和独立复算分开显示。

[1.0.0 操作与验收](docs/1.0.0.md) · [数据分析](docs/DATA-1.0.0.md) · [智能体](docs/AGENT-1.0.0.md) · [Milo 与文件操作](docs/MILO-1.0.0.md)

## 下载 · 1.1.0

| 平台 | 下载 | 使用方式 |
| --- | --- | --- |
| Windows x64 | [安装程序](https://github.com/ForrestGump618/ResearchOS/releases/download/v1.1.0/Research-OS-1.1.0-Windows-x64-Setup.exe) | 运行安装程序，需要 Edge WebView2 |
| Windows x64 | [免安装包](https://github.com/ForrestGump618/ResearchOS/releases/download/v1.1.0/Research-OS-1.1.0-Windows-x64-Portable.zip) | 完整解压，打开 `ResearchOS.exe` |
| macOS | [Universal 应用](https://github.com/ForrestGump618/ResearchOS/releases/download/v1.1.0/Research-OS-1.1.0-macOS-Universal.zip) | 包含 Apple Silicon 和 Intel 两种架构 |

Windows 版已启动验证，未做发行商签名。macOS 版已核对双架构和包内容，使用本地签名，尚未公证或在 Mac 真机验证。[查看校验值](https://github.com/ForrestGump618/ResearchOS/releases/download/v1.1.0/SHA256SUMS.txt)

第一次使用，建议先在 **设置 → 工作区** 新建一个空工作区，再用 [四行虚构数据](TNBC_QA.csv) 跑一遍[随访研究示例](docs/quick-start.md)。创建课题、整理资料和安排任务都可以直接在界面中完成。

## 助手对话

在右侧输入问题，按 **Enter** 或点发送即可。首次提问、继续追问和新建会话都直接发送。输入框下方可以切换模型和参考范围。

使用远程模型时，提问、上下文和工具读取的结果可能交给所选服务。需要缩小范围时，先选「只看已引用的资料」或「无上下文」。本机处理限制、重要写入审阅和外部工具授权保持原有规则。

## 用 Milo 接着上次的工作

点顶部的铃铛或雷达图标，打开 **Milo**。从「近况」看看有哪些事需要跟进，再从「足迹」找回上次谈过的资料。偏好变了，可以在「记忆」里更正，也可以直接告诉助手。

- 等同事交资料时，分别记下约定交付和下次联系的时间。延期沿用原任务，资料收齐就结束跟进。
- 同一份资料在不同会话里反复出现时，可以直接关注它的版本更新。
- 计划支持两周、一个月、三个月。从批次安排任务，会保留实验和批次的关联。
- 开启后台提醒后，关闭窗口保留托盘应用。完全退出后，只有已交给系统的定时提醒继续生效。

[使用 Milo 与功能对照](docs/1.1.0.md) · [下载 1.1.0 测试记录](https://github.com/ForrestGump618/ResearchOS/releases/download/v1.1.0/Research-OS-1.1.0-QA.zip)

## 交给研究助手

在工作区打开 **AI 助手**，点击 **＋ → 临时连接目录用于问答**。选好目录后，可以发送一段完整的需求。

> 阅读目录中的项目说明和随访表。按说明建立课题，登记两份原件，分出会前核对和会后整理两项任务。把核查会排到第一项任务下，核算结果写成笔记并关联原表。

执行时可以继续输入。比如在新任务还处于暂存阶段时，补充「撤回刚才的安排，只保留校对终稿」。完成后点击回复底部的记录名称，核对实际写入的内容。

<details>
<summary>查看助手的参考范围</summary>

![选择参考整个项目，或只看已引用的资料](docs/images/scope-0.9.2.png)

</details>

### 审阅与复算

写作时可以让助手生成修订，在右侧逐段编辑、采用或拒绝修改。提交后可以从回答下方打开对应版本。要核对分析笔记，点「复算」，或问助手「请用原表复算这份结果」。

[下载模拟评分表](docs/demo81.csv) · [查看操作步骤和手算结果](docs/studio-0.8.1.md) · [下载 0.8.1 复算示例记录](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.8.1/Research-OS-0.8.1-QA.zip)

> [!IMPORTANT]
> 课题工作区保存在本机。使用远程模型时，提问、选定内容、文件路径、按需读取的文本和查询结果可能发送给模型服务。连接目录前请核对资料范围。配置第三方连接器时，单独检查其工具权限。

## 从资料到结果

| 你想做什么 | 从这里开始 | 后续可以做什么 |
| --- | --- | --- |
| 跟进一项研究 | **文献 → 检索与发现** | 按检索式或标识符查找，收录题录、追踪更新、建立阅读任务 |
| 读懂一篇论文 | **文献 → 阅读器** | 搜索全文、标记原文、添加页内批注和书签 |
| 核对分析结果 | **项目 → 数据集** | 查看纳入行数、分析方案和运行版本，冻结结果后在本机复算 |
| 安排下一次复核 | **项目 → 任务 / 时间线** | 用任务表示工作进度，把实际占用的时段安排在任务下 |
| 复用其他课题的材料 | **数据 → 全部资产** | 按项目、类型和状态查找文献、数据集及方法 |

<details>
<summary><strong>查看文献检索、批注与分析版本的界面（0.7.1）</strong></summary>

### 检索与收录

![PubMed 检索结果与题录详情](docs/images/pubmed.png)

### 阅读与批注

![在虚构的随访报告中标记原文并记录页码](docs/images/reader.png)

### 数据集与分析运行

![同一数据集及其分析方案、两次运行和处理状态](docs/images/datasets.png)

</details>

## 文档

- [1.1.0 项目排期、文献补全与 Milo 复盘](docs/1.1.0.md)
- [1.0.0 在原助手中处理项目文件](docs/1.0.0.md) · 目录、执行、交付和复核
- [0.11.4 助手对话](docs/chat-0.11.4.md) · 直接发送与项目切换
- [0.11.3 Milo](docs/milo-0.11.3.md) · 项目记忆、阶段计划与持续跟进
- [0.11.2 知微](docs/zhiwei-0.11.2.md) · 近况、足迹和长期记忆
- [0.11.1 助手联调](docs/workspace-0.11.1.md) · 七轮场景、断流与重复调用
- [0.11.0 工作台](docs/workspace-0.11.0.md) · 项目导航、会议与助手回执
- [0.10.0 项目空间](docs/workspace-0.10.0.md) · 实验与批次、数据与任务

- [0.9.2 正式版](docs/dots-0.9.2.md) · 阶段计划、跨会话接续、文献更新和提醒
- [0.9.1 设置指南](docs/dots-0.9.1.md) · 本地记忆、后台运行和自动规划
- [0.9.0 工作台](docs/studio-0.9.md) · 任务、会话与工具实测
- [0.8.1 使用与验收](docs/studio-0.8.1.md) · 文档审阅、数据复算和测试范围

- [随访研究示例](docs/quick-start.md) · 导入、核算、排期和结果核对
- [使用与升级](使用与升级.md) · 安装、备份、模型连接和常见问题
- [验收与能力矩阵](验收与能力矩阵.md) · 已验证的流程、测试范围和已知限制
- [开发与测试](app/README.md) · 本地启动、目录结构和打包

## 本地开发

需要 Node.js、Rust 和对应平台的 Tauri 开发环境。在仓库根目录运行以下命令。

```sh
cd app
npm ci
npm run desktop
```

桌面端使用 Tauri 2、Rust、React 19 和 TypeScript。研究助手在应用内通过 LangGraph 调度工具。目录读取、凭据管理和本地查询由 Rust 处理。

## 许可与致谢

Research OS 的原创代码与文档采用 [MIT 许可证](LICENSE)。模型配置、计划解析和待办提醒部分参考并适配了 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.4.0-rc.1)，保留其[原始许可](app/src/agent/DSH-LICENSE.md)。第三方软件及界面中展示的外部文献内容保留各自的权利与许可。[第三方组件清单](licenses/THIRD-PARTY-NOTICES.txt)
