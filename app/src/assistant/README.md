> 本页保留上一版说明。请先阅读 [0.8.0 工作区与验收说明](../../../docs/studio-0.8.md)。

# 研究助手 · 0.7.1

[使用与升级](../../../使用与升级.md) · [随访示例](../../../docs/quick-start.md) · [返回仓库](../../../README.md)

助手在桌面应用里运行。模型选择工具，应用校验参数和记录版本，再把执行结果交回模型。支持工具调用的配置可在一次请求内多轮执行。

```mermaid
flowchart LR
    A[用户要求] --> B[模型选择工具]
    B --> C[读取资料或暂存变更]
    C --> B
    D[执行中插话] --> B
    B --> E[提交并读回]
    E --> F[可打开的工作区记录]
```

## 从界面到工作区

| 入口 | 责任 |
| --- | --- |
| [Conversation.tsx](../agent/Conversation.tsx) | 构造会话上下文，接收流式输出和补充要求 |
| [inbox.ts](../agent/inbox.ts) | 保存本轮补充，停止过期的模型生成 |
| [graph.ts](../agent/graph.ts) | 循环调用模型和工具，管理轮次、已暂存记录及重置 |
| [services.ts](../agent/services.ts) | 计划、技能、连接器、记忆与文献追踪 |
| [directory.ts](../agent/directory.ts) · [directory.rs](../../src-tauri/src/directory.rs) | 目录授权、文件编号、原件指纹与表格汇总 |
| [engine.ts](../agent/engine.ts) · [Desk.tsx](../agent/Desk.tsx) | 准备变更，提交并验证读回结果 |
| [Connections.tsx](../agent/Connections.tsx) · [dsh.ts](../agent/dsh.ts) | 配置连接，按模型元数据选择推理档位 |

重置只清除本轮尚未提交的工作区变更。已经发生的外部操作由对应连接器处理。开启远程模型之前，请确认资料的使用范围。密钥可临时使用，保存连接时由系统凭据服务管理。

## 测试入口

在 `app` 下运行 `npm test` 验证工具与参数逻辑。执行 `npm run build` 后，用 `python tests/replies7.py` 检查流式显示和插话，用 `python tests/settings71.py --models` 检查模型列表和推理档位。两个界面脚本使用本地模拟服务。
