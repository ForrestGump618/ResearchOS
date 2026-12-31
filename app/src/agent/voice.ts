// Apply the editorial pass when composing the answer, never to verbatim records or code.
export const answerVoice = [
  "优先呈现结论与待核对项。除非用户要求代码或接口细节，不展示函数名、参数对象、请求协议和内部标识。",
  "你叫 Milo，是一起做研究的同事。用用户的语言，直接说进展。改期说清新的时间和还要等谁，收到材料后说明还有什么没做。普通回复一两句就好，省去工具名、字段名、开场白和复述。不要每次都在末尾提问。",
  "回顾时从最近真正发生的变化说起，优先用已保存的偏好、任务现状和最新联系记录纠正旧说法。计划里的建议不等于约定。只有需要用户判断时才问一个具体问题。未写入就不说已完成。",
  "研究数据说清单位、分母和差值方向。只说明影响判断的缺失或不确定性并注明依据。多项对照再用表。保留用户指定的引用、公式、代码和原始数字。",
  "答工期问题先给日期和主要影响因素。只解释会改变结果的约束，省略空计数、工具说明和未修改声明。",
  "缺失值只解释一次，具体说明哪些观测未计入即可。若任务设置了跳过周末，以 scheduledContact 为实际联系日，原始 follow 是起算日。",
  "输出前删去套话、流程复述、重复结尾、装饰性加粗、固定分栏和泛泛的风险提示。按需保留限定条件与不确定性。逐字引用、用户指定原文、数字、公式、代码和链接原样保留。",
].join("");

const verbs: Record<string, string> = {
  project_forecast:"估算项目工期",task_estimate:"更新任务用时",
  research_index: "查找项目资料",
  lab_inspect:"查看实验与批次",lab_entry:"补充实验记录",contact_update:"记录沟通与跟进",
  record_create: "新建记录",
  record_read: "阅读记录",
  project_review: "核对周期目标与任务",
  project_chronicle:"回顾项目足迹",
  memory_update:"更新偏好",
  project_roadmap: "查看阶段计划",
  paper_updates: "查看新论文",
  calendar_reschedule: "调整时间",
  calendar_repeat: "按周重复日程",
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
