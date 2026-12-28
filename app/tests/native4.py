from native3 import *
def tool(p,text):
 click(p,'选择工具')
 entry=p.locator('.toolList input')
 entry.fill(text)
 p.locator('.toolList [cmdk-item]').first.click()
def sel(p,name,value):
 p.locator('.toolForm').get_by_role('combobox',name=name,exact=True).click()
 p.get_by_role('option').filter(has_text=value).first.click()
def typed(p,name,value):
 p.locator('.toolForm').get_by_label(name).first.fill(value)
def pick(p,n):
 sel(p,'操作对象','第 '+str(n)+' 步')
def safeShot(p,n):
 p.wait_for_timeout(350);p.screenshot(path=qa2/('v4-'+n+'.png'),scale='css')
def add(p):click(p,'加入计划')
def inspectRecord(p,name,tab,shotname):
 click(p,'智能工作台');send(p,'打开 '+name);click(p,'添加内容');click(p,tab)
 safeShot(p,shotname);p.keyboard.press('Escape');p.wait_for_timeout(300)
def run4():
 with sync_playwright() as pw:
  with session(pw) as p:
   click(p,'智能工作台');send(p,'新建项目 临床随访；新建任务 校对图注；完成它；新建记录 组会要点')
   p.locator('.diff3').nth(2).wait_for();safeShot(p,'chain');click(p,'查看 4 个步骤');safeShot(p,'expanded');click(p,'收起 4 个步骤')
   p.locator('.diff3 input').first.uncheck();click(p,'确认执行 · 2')
   p.locator('.desk [role=alert]').wait_for()
   assert not live(p)
   p.locator('.diff3 input').first.check();commitPlan(p,3)
   db=live(p);project=next(x for x in db if x['kind']=='project')
   assert next(x for x in db if x['kind']=='task' and x['status']=='done')['projectId']==project['id']
   print('PASS dependency preview, exclusion guard and new project with completed task')
   click(p,'智能工作台');send(p,'新建实验 周会记录；新建论文 写作提纲')
   commitPlan(p,2)
   inspectRecord(p,'周会记录','高级排程','planning')
   inspectRecord(p,'写作提纲','来源详情','evidence')
   text=b'id,group,value\n001,A,1\n002,A,2\n003,A,5\n004,A,6\n001,B,2\n002,B,3\n003,B,9\n004,B,12\n005,A,7\n006,A,NA'
   sendfile(p,'pilot.csv',text)
   finish(p,'复制入库并保存概况')
   click(p,'智能工作台')
   tool(p,'从表格创建分析映射')
   sel(p,'操作对象','pilot.csv')
   for name,value in [('读数列','value'),('标题','测量差值'),('独立单位 ID 列','id'),('分组列','group'),('量纲','分')]:typed(p,name,value)
   sel(p,'设计','配对');sel(p,'统计方法','比较')
   safeShot(p,'mapping')
   add(p);tool(p,'预检分析分母');pick(p,1);add(p)
   tool(p,'按已存映射运行');pick(p,1);add(p)
   tool(p,'从冻结结果生成分析笔记');pick(p,3);typed(p,'标题','分析小结');add(p)
   safeShot(p,'steps');click(p,'生成计划');p.locator('.diff3').nth(2).wait_for()
   safeShot(p,'results');click(p,'查看 4 个步骤');p.locator('.agentStep pre').first.wait_for();click(p,'收起 4 个步骤')
   assert not any(t['kind']=='run' for t in live(p))
   commitPlan(p,3)
   x=next(x for x in live(p) if x['kind']=='run')
   assert x['run']['summary']['comparison']['result']['nA']==4
   assert abs(x['run']['summary']['comparison']['result']['p']-.09172111331157)<1e-9
   assert next(t for t in live(p) if t['title']=='分析小结')['origin']['id']==x['id']
   print('PASS native CSV → mapping → paired QC → frozen run → note')
  with session(pw) as p:
   click(p,'智能工作台');send(p,'打开 '+x['id'])
   p.locator('.estimate').wait_for()
   safeShot(p,'stats')
   click(p,'追溯 8 行');p.wait_for_timeout(450);safeShot(p,'trace')
   click(p,'时间轴')
   click(p,'智能工作台');send(p,'复算 '+x['id']);commitPlan(p,1)
   assert any(t.get('run',{}).get('equal') for t in live(p))
   print('PASS persisted interval and replay')
   click(p,'设置');click(p,'智能体');click(p,'本机自动化')
   p.get_by_role('combobox',name='触发条件').click()
   p.get_by_role('option',name='任务状态变化').click()
   p.get_by_label('自动预检',exact=False).first.check()
   p.get_by_label('自动化指令').fill('新建记录 进度已变')
   click(p,'添加规则');p.keyboard.press('Escape')
   click(p,'智能工作台');send(p,'新建任务 周报');commitPlan(p,1)
   p.get_by_role('button',name='自动化待核对').wait_for(timeout=9000)
   p.wait_for_timeout(780);click(p,'自动化待核对');p.locator('.ruleCard summary').wait_for()
   assert not any(t['title']=='进度已变' for t in live(p))
   safeShot(p,'automation')
   print('PASS automatic local planning without auto-write')
  with session(pw) as p:
   click(p,'自动化待核对');click(p,'核对');p.locator('.diff3').wait_for()
   commitPlan(p,1);p.wait_for_timeout(900)
   assert sum(t['title']=='进度已变' for t in live(p))==1
   assert not p.get_by_role('button',name='自动化待核对').count()
   print('PASS restart pending approval, exactly one note and no loop')
if __name__=='__main__':run4()
