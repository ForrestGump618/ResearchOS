from native2 import *
import io,fitz,openpyxl
def payload(name,b):
 return {'name':name,'mimeType':'application/octet-stream','buffer':b}
def sendfile(p,name,b):
 click(p,'新建')
 p.locator('.capture input[type=file]').first.set_input_files(payload(name,b))
def send(p,q):
 p.get_by_label('任务描述').fill(q);click(p,'发送')
def commitPlan(p,n):
 click(p,'确认执行 · '+str(n))
 p.locator('.desk summary').first.wait_for()
 assert '已读回' in p.locator('.desk summary').first.inner_text(),p.locator('.desk').inner_text()
 p.keyboard.press('Escape')
def main():
 with sync_playwright() as pw:
  with session(pw) as p:
   click(p,'智能工作台');send(p,'新建任务 核对图注；新建记录 方法笔记')
   p.locator('.diff3').nth(1).wait_for();assert not live(p)
   shot(p,'multi');click(p,'收起工作台')
   click(p,'新建');p.locator('[data-command]').fill('临时草稿');p.keyboard.press('Escape')
   click(p,'继续工作台');p.locator('.diff3').nth(1).wait_for()
   assert not live(p);print('PASS minimize, edit and resume')
   click(p,'稍后');p.get_by_role('button',name='继续核对').wait_for()
  with session(pw) as p:
   click(p,'智能工作台');click(p,'历史');click(p,'继续核对');commitPlan(p,2)
   assert len(live(p))==2
   print('PASS persisted plan and grouped commit')
   click(p,'智能工作台');send(p,'完成任务 核对图注；方法笔记改名为讨论准备')
   p.locator('.diff3 input').last.uncheck()
   commitPlan(p,1)
   assert next(x for x in live(p) if x['kind']=='task')['status']=='done'
   assert next(x for x in live(p) if x['kind']=='note')['title']=='方法笔记'
   p.keyboard.press('Control+z');p.wait_for_timeout(550)
   assert next(x for x in live(p) if x['kind']=='task')['status']!='done'
   print('PASS selected diff, task readback and undo')
   click(p,'智能工作台');click(p,'选择工具');p.locator('.toolList input').fill('创建项目');p.locator('.toolList [cmdk-item]').first.click()
   p.locator('.toolForm').get_by_label('标题').first.fill('补充资料')
   click(p,'加入计划');click(p,'生成计划');commitPlan(p,1)
   assert any(x['kind']=='project' and x['title']=='补充资料' for x in live(p))
   print('PASS parameterized tool UI')
   click(p,'设置');click(p,'智能体');click(p,'模型与供应商')
   p.get_by_placeholder('连接名称').fill('本机示例')
   p.get_by_label('完整对话接口').fill('http://127.0.0.1:11434/api/chat')
   p.get_by_placeholder('模型 ID').fill('fixture');click(p,'保存配置');p.locator('.leafBack').click();click(p,'本机自动化')
   p.get_by_role('combobox',name='触发条件').click();p.get_by_role('option',name='任务状态变化').click()
   click(p,'添加规则')
   shot(p,'prefs');p.keyboard.press('Escape')
   click(p,'智能工作台');send(p,'完成任务 核对图注');commitPlan(p,1)
   click(p,'自动化待核对');click(p,'核对')
   assert p.get_by_label('任务描述').input_value()=='列出待办'
   p.keyboard.press('Escape')
   print('PASS saved endpoint, task change trigger')
   doc=fitz.open()
   for i in range(2):
    page=doc.new_page(width=550,height=730)
    page.insert_text((40,60),'Research Notes / Page '+str(i+1),fontsize=24)
   sendfile(p,'source.pdf',doc.tobytes())
   click(p,'阅读')
   p.locator('.pdfReader canvas:visible').wait_for()
   p.locator('.pdfReader [aria-label="下一页"]').click()
   p.get_by_text('第 2 页',exact=True).wait_for()
   p.get_by_label('页批注').fill('页码回跳验证');click(p,'添加到第 2 页');shot(p,'pdf')
   p.keyboard.press('Escape')
   finish(p)
   pdf=next(x for x in live(p) if x['kind']=='reference')
   assert pdf['annotations'][0]['page']==2
   click(p,'智能工作台');send(p,'打开 source.pdf');click(p,'阅读 · 1')
   p.locator('.pageMark button').first.click()
   p.get_by_text('第 2 页',exact=True).wait_for()
   p.locator('.pdfReader canvas:visible').wait_for()
   p.keyboard.press('Escape');p.keyboard.press('Escape')
   print('PASS native PDF renderer, page annotation and jump')
   book=openpyxl.Workbook()
   book.active.title='说明';sheet=book.create_sheet('汇总')
   sheet.append(['id','value']);sheet.append(['001',0]);sheet.append(['002','NA'])
   b=io.BytesIO();book.save(b)
   sendfile(p,'fixture.xlsx',b.getvalue());click(p,'汇总');p.locator('.sheet').wait_for()
   assert '001' in p.locator('.sheet').inner_text()
   shot(p,'workbook');finish(p,'复制入库并保存概况')
   assert any(len(t.get('files',[]))==2 for t in live(p))
   print('PASS xlsx sheet picker, leading zeros, source retention')
   sendfile(p,'sources.ris',b'TY  - JOUR\nTI  - Synthetic Article\nDO  - 10.100/test\nER  -\nTY  - JOUR\nTI  - Same\nDO  - 10.100/test\nER  -')
   finish(p,'导入所选题录')
   assert len([x for x in live(p) if x.get('doi')=='10.100/test'])==1
   print('PASS RIS dedup')
   click(p,'智能工作台');send(p,'新建任务 保留；新建任务 排除')
   p.locator('.diff3 input').last.uncheck();click(p,'稍后');click(p,'继续核对')
   assert not p.locator('.diff3 input').last.is_checked();commitPlan(p,1)
   assert not any(x['title']=='排除' for x in live(p))
   print('PASS paused exclusion')
if __name__=='__main__':main()
