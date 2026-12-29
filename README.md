> **0.11.1 开发版** · [七轮科研联调、助手断流恢复与 V2.0 逐章验收](docs/workspace-0.11.1.md)

> **0.11.0 开发版** · [项目导航、助手回执、腾讯会议与 V2.0 验收](docs/workspace-0.11.0.md)

> **0.10.0 开发分支** · [项目工作区、实验批次、资料链接与逐章验收](docs/workspace-0.10.0.md)　下方保留此前版本说明。

<div align="center">
  <img src="app/icon.svg" alt="Research OS" width="76">
  <h1>Research OS</h1>
<p><a href="docs/dots-0.9.2.md"><strong>0.9.2 正式版 · 季度计划、跨会话跟进与提醒</strong></a></p>
  <p><strong>从读到一篇文献，到复核一张结果表。</strong></p>
  <p>一款面向个人研究者的桌面科研工作台，支持 Windows 和 macOS。</p>
  <p>
    <a href="https://github.com/ForrestGump618/ResearchOS/releases/tag/v0.9.2"><strong>下载 0.9.2</strong></a> ·
    <a href="docs/quick-start.md">跟做示例</a> ·
    <a href="使用与升级.md">使用手册</a> ·
    <a href="app/README.md">开发指南</a> ·
    <a href="LICENSE">MIT</a>
  </p>
</div>

![论文审阅时逐段比较原文与建议，单独采用或拒绝修改](docs/images/review-0.9.2.png)

打开课题，先看上次更新了什么、哪些结果需要复核、今天有什么安排。选中一条结果，可以继续查看对应的分析运行、数据集和来源记录。文献、笔记和任务也可以从同一课题中打开。

## 开始使用

| 平台 | 下载 | 使用方式 |
| --- | --- | --- |
| Windows x64 | [安装程序](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.9.2/Research-OS-0.9.2-Windows-x64-Setup.exe) | 运行安装程序，需要 Edge WebView2 |
| Windows x64 | [免安装包](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.9.2/Research-OS-0.9.2-Windows-x64-Portable.zip) | 完整解压，打开 `ResearchOS.exe` |
| macOS | [Universal 应用](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.9.2/Research-OS-0.9.2-macOS-Universal.zip) | 包含 Apple Silicon 和 Intel 两种架构 |

Windows 版已启动验证，未做发行商签名。macOS 版已核对双架构和包内容，使用本地签名，尚未公证或在 Mac 真机验证。[查看校验值](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.9.2/SHA256SUMS.txt)

第一次使用，建议先在 **设置 → 工作区** 新建一个空工作区，再用 [四行虚构数据](TNBC_QA.csv) 跑一遍[随访研究示例](docs/quick-start.md)。创建课题、整理资料和安排任务都可以直接在界面中完成。

## 用 DOTS 接着上次的工作

打开铃铛里的 **记忆与关注**，选择两周、一个月或三个月，生成阶段计划。需要时，把其中一步排进日历。下次打开新会话，可以直接问「上次那份计划，哪些已经安排好了？」

- 在新会话中接着讨论，优先参考最近更正和关联记录的当前状态。
- 订阅 PubMed 后，助手可以从未读论文里找出新文章。重复刷新相同结果不会增加未读数。
- 开启后台提醒后，关闭窗口会保留托盘应用。完全退出后只有已交给系统的定时提醒继续生效。

[设置自动跟进](docs/dots-0.9.1.md) · [0.9.2 使用与验收](docs/dots-0.9.2.md) · [下载测试记录](https://github.com/ForrestGump618/ResearchOS/releases/download/v0.9.2/Research-OS-0.9.2-QA.zip)

## 交给研究助手

在工作区打开 **智能工作台**，点击 **＋ → 连接本地项目目录**。选好目录后，可以发送一段完整的需求。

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
