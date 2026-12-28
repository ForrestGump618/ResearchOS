from native3 import *
def assert_panel(p,name):
 p.wait_for_timeout(280)
 v=p.locator('[data-modal]:visible').last
 size=v.evaluate("""e=>[e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight,...Array.from(e.querySelectorAll('.pref3,.editorBody,.leafSection,.leafInside,.desk,.leafMenu')).map(t=>t.scrollWidth-t.clientWidth)]""")
 assert size[1]<=size[0]+2 and all(t<4 for t in size[4:]),(name,size)
 p.screenshot(path=qa2/("panel-"+name+".png"),scale='css')
 print('PASS panel',name,size)
def part(p,n):
 click(p,'添加内容')
 p.locator('.leafMenu').get_by_role('button',name=n,exact=True).first.click()
def run(p):
 click(p,'新建项目');title(p,'队列随访')
 assert not p.locator('.editor input[type=checkbox],.editor .bodyToggle').count()
 assert_panel(p,'project')
 click(p,'选择项目颜色');assert_panel(p,'palette');click(p,'项目颜色 2')
 finish(p,'创建项目')
 click(p,'添加到待办');assert_panel(p,'task');title(p,'复核随访记录');finish(p,'创建任务')
 assert len(live(p))==2
 print('PASS title only project and task')
 click(p,'复核随访记录')
 p.get_by_label('正文',exact=True).fill('核对原始记录与汇总表中的日期。记录差异，留待组会讨论。')
 click(p,'添加内容');assert_panel(p,'menu')
 p.locator('.leafMenu').get_by_text('准备事项').click()
 for i,txt in enumerate(['收齐反馈表','核对随访日期','准备讨论提纲']):
  f=p.get_by_placeholder('添加一项准备',exact=False);f.fill(txt);f.press('Enter')
 p.get_by_label('完成准备 收齐反馈表').check()
 assert_panel(p,'checklist')
 p.get_by_label('准备详情').first.click()
 p.get_by_label('负责人').first.fill('协作组');assert_panel(p,'details')
 p.get_by_label('准备详情').first.click()
 p.locator('.leafHeading').first.click()
 p.wait_for_timeout(290)
 assert p.locator('.leafFold').first.bounding_box()['height']<3
 p.locator('.leafHeading').first.click()
 part(p,'子任务');p.get_by_placeholder('子任务标题').first.fill('更新随访图');assert_panel(p,'child')
 part(p,'提醒');assert_panel(p,'alarm')
 part(p,'等待与跟进');p.get_by_label('正在等待').fill('反馈表');p.get_by_label('下一步').fill('核对编号');assert_panel(p,'waiting')
 part(p,'结果与产出');p.get_by_placeholder('写下结果',exact=False).fill('已复核两次记录。');click(p,'增加产出');p.get_by_placeholder('产出名称').fill('复核小结');assert_panel(p,'output')
 part(p,'附件')
 p.locator('.editor input[type=file]').first.set_input_files(payload('audit.txt',b'Verified'))
 p.get_by_text('audit.txt',exact=True).first.wait_for()
 assert_panel(p,'files')
 finish(p,'保存')
 xs=live(p);x=next(t for t in xs if t['title']=='复核随访记录')
 assert len(x['checklist'])==3 and x['checklist'][0]['owner']=='协作组' and x['checklist'][0]['done'] and x['outcome'] and x['files']
 assert {t['title'] for t in xs if t.get('origin',{}).get('id')==x['id']}=={'复核小结','更新随访图'}
 print('PASS persisted modules and linked outputs')
 click(p,'项目菜单');click(p,'任务列表');record=p.locator('.recordLine',has_text='复核随访记录').first
 record.wait_for();shot(p,'list');click(p,'返回看板')
 click(p,'复核随访记录');part(p,'时间安排');assert_panel(p,'time')
 p.locator('.editor .metaToggle').first.click();part(p,'方法引用');assert_panel(p,'method')
 part(p,'资源引用');assert_panel(p,'resource')
 part(p,'高级排程');assert_panel(p,'schedule')
 click(p,'更多操作');click(p,'历史版本');assert_panel(p,'versions')
 click(p,'返回正文');p.keyboard.press('Escape')
 print('PASS project list, references, advanced planning and version access')
 click(p,'更新随访图');p.get_by_label('正文',exact=True).fill('引用 @')
 p.get_by_label('查找引用').fill('复核小结');assert_panel(p,'mention')
 p.locator('.leafPicker button').first.click()
 assert p.locator('.tiptap a[href^="#ros-"]').count()==1
 finish(p,'保存')
 click(p,'更新随访图');click(p,'预览');p.locator('.prose .leafLink').wait_for();assert_panel(p,'render')
 p.keyboard.press('Escape')
 click(p,'项目菜单');click(p,'项目设置')
 p.locator('.leafPrivacy summary').click()
 assert_panel(p,'privacy');p.keyboard.press('Escape')
 click(p,'智能工作台');assert_panel(p,'agent')
 send(p,'新建任务 准备例会；添加准备：核对数字；拆分子任务：汇总反馈；登记产出：会议材料')
 p.locator('.diff3').nth(2).wait_for();assert_panel(p,'review');commitPlan(p,3)
 assert next(t for t in live(p) if t['title']=='准备例会')['checklist'][0]['text']=='核对数字'
 print('PASS agent multi task child and result')
 click(p,'设置');click(p,'智能体');assert_panel(p,'settings')
 for i,n in enumerate(['模型与供应商','MCP 连接','科研技能','上下文与记忆','本机自动化','权限与隐私','使用记录']):
  click(p,n);assert_panel(p,'section'+str(i));p.locator('.leafBack').first.click()
 p.keyboard.press('Escape')
 click(p,'复核随访记录');click(p,'问助手');send(p,'完成任务');commitPlan(p,1)
 assert next(t for t in live(p) if t['id']==x['id'])['status']=='done'
 click(p,'已完成');p.get_by_text('复核随访记录',exact=True).first.wait_for()
 print('PASS context and lifecycle')
if __name__=='__main__':
 with sync_playwright() as pw:
  with session(pw) as p:run(p)
  with session(pw) as p:
   assert any(t.get('completedAt') and t['title']=='复核随访记录' and t['files'] and len(t['checklist'])==3 for t in live(p))
   print('PASS task reopened across desktop restart')
