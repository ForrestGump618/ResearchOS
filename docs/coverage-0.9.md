# Research OS 0.9.0 · 智能体工具覆盖

Windows 隔离工作区 · DeepSeek 官方接口 · deepseek-flash

覆盖 **104 / 104 个工具名**，分为 13 组用例。一次成功批次代表工具调用已返回。重点结果另行读回，见使用与验收文档。

同一批次若有错误，批内每个工具均计入失败列。失败次数包含参数修正、重试和对已开始任务的排期保护。记录来自本轮开发中的多次构建，每组保留一次完整回放。测试采用合成数据和公开文献。

| 场景 | 验收范围 | 检查项（含临时密钥存储检查） |
|---|---|---|
| natural | 自由指令建课题、任务依赖、明日子日程、文档续改 | project, slots, predecessor, read, edit, storage |
| migration | 本地目录读取、SQL、项目整理与原件哈希 | contents, source, files, plan, storage |
| lab | 重复测量、缺失、运行版本、复算和 SQL | runs, report, values, storage |
| assets | 缺失值、批注汇编、引文、修订、送测跟进、排期 | missing, highlights, revised, quote, contact, schedule, storage |
| docs | 两页 PDF、摘录、图注、修回、标签、版本 | excerpt, revision, edited, related, tag, storage |
| tasks | 项目属性、前置关系、时间冲突、改期和归属 | meeting, assignment, summary, storage |
| pub | PubMed 检索、收录、筛选、阅读笔记 | pmid, full, screen, note, storage |
| methods | 项目归属、讨论、方法模板、任务状态、归档与恢复 | membership, follow, template, observe, copy, source, archived, restore, storage |
| dots | 偏好、提醒、订阅、子任务与会话管理 | memory, watch, retained, sessions, deleted, preserved, snooze, storage |
| mcp | 本机 MCP 服务枚举及调用 | mcp, storage |
| nav | 日历与检索页面跳转 | storage |
| open | 打开指定原文 | opened, storage |
| interrupt | 执行时插话并撤回暂存 | reset, storage |

## 逐项记录

| 工具 | 成功批次 | 失败批次 | 首次成功场景（本轮保留记录） |
|---|---:|---:|---|
| `analysis_compare` | 1 | 0 | lab/compare |
| `analysis_configure` | 1 | 0 | lab/lab |
| `analysis_list` | 3 | 0 | lab/lab |
| `analysis_replay` | 1 | 0 | lab/replay |
| `analysis_report` | 1 | 0 | lab/compare |
| `analysis_review` | 1 | 0 | lab/lab |
| `analysis_rows` | 1 | 0 | lab/replay |
| `analysis_run` | 1 | 0 | lab/lab |
| `asset_list` | 1 | 0 | assets/assets |
| `asset_profile` | 1 | 1 | assets/assets |
| `attachment_list` | 1 | 0 | lab/upload |
| `attachment_read` | 1 | 0 | lab/upload |
| `calendar_conflicts` | 1 | 0 | tasks/agenda |
| `calendar_free` | 1 | 0 | tasks/agenda |
| `calendar_list` | 2 | 0 | tasks/agenda |
| `calendar_remind` | 1 | 0 | tasks/reschedule |
| `calendar_repeat` | 1 | 0 | tasks/reschedule |
| `calendar_reschedule` | 1 | 0 | tasks/reschedule |
| `change_history` | 1 | 0 | docs/history |
| `cohort_query` | 2 | 0 | lab/sql |
| `cohort_replay` | 1 | 0 | lab/recalculate |
| `cohort_save` | 1 | 0 | lab/sql |
| `connector_info` | 1 | 0 | mcp/mcp |
| `connector_run` | 1 | 0 | mcp/mcp |
| `delivery_follow` | 1 | 0 | assets/delivery |
| `directory_query` | 3 | 0 | migration/read |
| `directory_read` | 7 | 0 | migration/read |
| `directory_search` | 6 | 0 | migration/read |
| `discussion_follow` | 1 | 0 | methods/membership |
| `document_read` | 2 | 0 | assets/revise |
| `document_revise` | 1 | 0 | assets/revise |
| `document_version` | 1 | 0 | docs/history |
| `evidence_link` | 1 | 0 | docs/manuscript |
| `explore_open` | 1 | 0 | nav/explore_open |
| `gantt_list` | 1 | 0 | methods/gantt |
| `gantt_schedule` | 1 | 1 | assets/schedule |
| `manuscript_caption` | 1 | 0 | docs/manuscript |
| `manuscript_check` | 1 | 0 | docs/revision |
| `manuscript_panel` | 1 | 0 | docs/manuscript |
| `manuscript_revision` | 1 | 0 | docs/revision |
| `memory_save` | 2 | 0 | dots/remember |
| `method_apply` | 1 | 0 | methods/apply |
| `method_extract` | 1 | 0 | methods/repeat |
| `method_template` | 1 | 0 | methods/membership |
| `pdf_excerpt` | 1 | 0 | docs/pdf |
| `pdf_find` | 1 | 0 | docs/pdf |
| `pdf_read` | 1 | 0 | docs/pdf |
| `pdf_summary` | 1 | 0 | assets/summary |
| `project_archive` | 1 | 0 | methods/archive |
| `project_color` | 1 | 0 | tasks/start |
| `project_create` | 4 | 0 | methods/init |
| `project_digest` | 1 | 0 | tasks/reopen |
| `project_membership` | 1 | 0 | methods/membership |
| `project_pin` | 1 | 0 | tasks/start |
| `project_restore` | 1 | 0 | methods/restore |
| `project_summary` | 2 | 0 | tasks/finish |
| `publication_search` | 1 | 0 | pub/search |
| `record_append` | 2 | 0 | docs/append |
| `record_connect` | 1 | 0 | methods/links |
| `record_create` | 20 | 2 | docs/docs |
| `record_links` | 2 | 0 | docs/tags |
| `record_open` | 1 | 0 | open/open |
| `record_read` | 10 | 0 | docs/append |
| `record_rename` | 1 | 0 | docs/append |
| `record_replace` | 1 | 0 | docs/history |
| `reference_add` | 1 | 1 | pub/search |
| `reference_annotations` | 2 | 0 | assets/quote |
| `reference_note` | 1 | 0 | pub/screen |
| `reference_quote` | 1 | 0 | assets/quote |
| `reference_screen` | 1 | 0 | pub/screen |
| `research_delegate` | 1 | 0 | dots/steps |
| `research_index` | 46 | 2 | assets/summary |
| `search` | 1 | 0 | lab/lab |
| `skill_read` | 1 | 0 | dots/steps |
| `slot_assign` | 1 | 0 | tasks/reschedule |
| `source_link` | 1 | 0 | methods/links |
| `table_dictionary` | 2 | 1 | lab/lab |
| `tag_add` | 1 | 0 | docs/append |
| `tag_list` | 1 | 0 | docs/tags |
| `tag_remove` | 1 | 0 | docs/tags |
| `task_child` | 1 | 1 | tasks/prepare |
| `task_complete` | 1 | 0 | tasks/finish |
| `task_extract` | 1 | 0 | docs/append |
| `task_link` | 1 | 1 | tasks/prepare |
| `task_list` | 4 | 0 | tasks/prepare |
| `task_observe` | 1 | 0 | methods/apply |
| `task_output` | 1 | 0 | tasks/record |
| `task_overdue` | 1 | 0 | tasks/prepare |
| `task_prepare` | 1 | 0 | methods/apply |
| `task_prepare_add` | 1 | 1 | tasks/prepare |
| `task_prioritize` | 1 | 2 | tasks/prepare |
| `task_reopen` | 1 | 0 | tasks/reopen |
| `task_repeat` | 1 | 0 | methods/repeat |
| `task_require` | 2 | 2 | natural/plan |
| `task_slot` | 4 | 1 | migration/plan |
| `task_stage` | 1 | 0 | methods/apply |
| `task_start` | 1 | 0 | tasks/record |
| `task_wait` | 1 | 0 | tasks/record |
| `todo_write` | 3 | 0 | dots/steps |
| `view_open` | 2 | 0 | nav/view_open |
| `watch_publications` | 1 | 0 | dots/remember |
| `workflow_plan` | 4 | 0 | dots/steps |
| `workflow_reset` | 1 | 0 | interrupt/interrupt |
| `workspace_overview` | 1 | 0 | tasks/reopen |
