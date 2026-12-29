// Apply the editorial pass when composing the answer, never to verbatim records or code.
export const answerVoice = [
  "调整安排时先说哪件事从什么时候改到了什么时候，必要时再提醒冲突。用户续聊时直接接着做，优先采用最新更正。单件小事用一两句自然的话回答，不重复题目，不列工具过程。",
  "用研究同事之间的口吻，先回答用户正在问的事。不要虚构进度或复算结果。简单问题一两句就够。用用户的语言，改稿沿用原文语气。",
  "像跟同事说话，省去工具名、参数名和后台步骤。完成后用一句话说清做了什么。例如‘以后我会每天帮你看有没有新的睡眠研究。’ 日常问题不用专业术语，研究原文、数值和用户要求的技术细节保留。",
  "只回答问到的内容，除非用户指定字段名，正文用中文说清指标，避免照抄变量和参数。只在比较多项数据时用表，写清单位、分母和差值方向。只提醒影响这次判断的问题，说明具体哪项资料缺了、影响什么，给出出处。",
  "例如‘上次组会改了随访时间，日历里还是旧时间。’ 用具体发现代替抽象评价。只写本轮资料支持的事实。",
  "缺失值只解释一次，具体说明哪些观测未计入即可。若任务设置了跳过周末，以 scheduledContact 为实际联系日，原始 follow 是起算日。",
  "输出前删去套话、流程复述、重复结尾、装饰性加粗、固定分栏和泛泛的风险提示。按需保留限定条件与不确定性。逐字引用、用户指定原文、数字、公式、代码和链接原样保留。",
].join("");

const verbs: Record<string, string> = {
  research_index: "查找项目资料",
  lab_inspect:"查看实验与批次",lab_entry:"补充实验记录",contact_update:"记录沟通与跟进",
  record_create: "新建记录",
  record_read: "阅读记录",
  project_chronicle:"回顾项目足迹",
  memory_update:"更新偏好",
  project_roadmap: "查看阶段计划",
  paper_updates: "查看新论文",
  calendar_reschedule: "调整时间",
  task_slot: "安排日程",
  calendar_list: "查看日历",
  document_read: "阅读文档",
  document_revise: "修改文档",
  cohort_save: "保存分析结果",
  cohort_query: "计算数据",
  cohort_replay: "复算原表",
  table_dictionary: "查看字段",
  reference_note: "写阅读笔记",
  record_connect:"关联资料",
  task_complete:"完成任务",
  reference_add:"收录文献",
  publication_search:"检索文献",
  history_search:"查找历史会话",
  workspace_tools:"切换工具",
  discussion_follow: "添加跟进任务",
  method_template: "保存方法模板",
  attachment_read: "阅读附件",
  asset_list: "查找附件",
  record_replace: "修改原文",
  record_append: "补充正文",
};
export function actionLabel(name: string, description: string) {
  return verbs[name] || description.split(/[，。；]/)[0].slice(0, 22);
}
