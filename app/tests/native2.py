"""Temporary workspace, isolated user profile. Launch the compiled desktop app."""
from native import *
import base64,threading,http.server
os.environ["PLAYWRIGHT_BROWSERS_PATH"]=str(Path.home()/'AppData/Local/ms-playwright')
qa2=root.parent/'qa6'
qa2.mkdir(exist_ok=True)
def shot(p,n):
 p.wait_for_timeout(220)
 p.screenshot(path=qa2/('desktop-'+n+'.png'))
def snapdata(p):return invoke(p,'workspace')
def command(p,text):
 click(p,'新建')
 el=p.locator('[data-command]');el.fill(text);el.press('Enter')
def enter(p,text):
 command(p,text)
 p.locator('.capture').wait_for(state='detached')
def live(p):
 data=snapdata(p)
 return [x for x in data['items'] if not x.get('deleted')]
def protocol(p):
 class Local(http.server.BaseHTTPRequestHandler):
  def do_POST(self):
   request=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
   if self.path=='/Chat':value={'choices':[{'message':{'content':'模型收到问题'}}]}
   elif self.path=='/Ollama':value={'message':{'content':'模型收到问题'}}
   elif self.path=='/Responses':value={'output':[{'content':[{'text':'模型收到问题'}]}]}
   elif self.path=='/Anthropic':value={'content':[{'text':'模型收到问题'}]}
   else:value={'candidates':[{'content':{'parts':[{'text':'模型收到问题'}]}}]}
   self.send_response(200);self.send_header('Content-type','application/json');self.end_headers();self.wfile.write(json.dumps(value).encode())
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  for name in ['Chat','Ollama','Responses','Gemini','Anthropic']:
   res=invoke(p,'ask_model',workspaceId=snapdata(p)['workspaceId'],scope={},input={'endpoint':'http://127.0.0.1:'+str(server.server_port)+'/'+name,'model':'fixture','protocol':name,'key':'','text':'test'})
   assert res=='模型收到问题'
   print('PASS loopback mock',name)
 finally:server.shutdown()
def test():
 with sync_playwright() as pw:
  with session(pw) as p:
   assert not live(p)
   click(p,'新建');p.keyboard.press('Escape');assert not live(p)
   enter(p,'第一条科研记录')
   enter(p,'明天下午三点组会，提前半小时提醒我')
   enter(p,'晚半小时')
   row=next(x for x in live(p) if x['kind']=='meeting')
   assert row['time']=='15:30' and row['endTime']=='16:30' and row['lead']==30 and row['date']==str(date.today()+timedelta(days=1)),row
   print('PASS R01/R02 capture, meeting, shift')
   p.locator('.clockTile').first.click()
   body=p.get_by_label('正文',exact=True).first
   body.fill('周五前核对缺失值')
   p.locator('.fileArea input[type=file]').set_input_files({'name':'table.csv','mimeType':'text/csv','buffer':b'id,age,batch\n001,45,A\n002,,B\n003,0,NA'})
   p.get_by_text('table.csv',exact=False).first.wait_for()
   finish(p,'保存')
   p.locator('.clockTile').first.click()
   click(p,'转为任务'); finish(p,'创建任务')
   task=next(x for x in live(p) if x['kind']=='task')
   assert task['origin']['id']==row['id']
   print('PASS meeting file and linked task',task['date'])
   click(p,'设置');click(p,'外观');click(p,'森林');click(p,'保存外观')
   protocol(p)
  with session(pw) as p:
   assert len(live(p))==3 and p.evaluate("JSON.parse(localStorage.appearance2).name")=='森林'
   print('PASS restart and appearance')
   command(p,'上次组会那张表，缺了哪些字段？')
   p.locator('.sheet').wait_for()
   assert p.locator('.sheet th').all_text_contents()[1].endswith('缺失 1')
   shot(p,'profile')
   q=p.locator('[data-command]')
   q.fill('把刚才的结果放回纪要，把核对任务改到下周一');q.press('Enter')
   p.get_by_text('确认变更',exact=True).wait_for();shot(p,'review')
   click(p,'稍后继续')
  with session(pw) as p:
   click(p,'新建')
   click(p,'继续核对')
   p.locator('.sheet').wait_for()
   click(p,'预览写回变更')
   p.get_by_text('确认变更',exact=True).wait_for()
   print('PASS resume plan after restart, no automatic submission')
   finish(p,'确认并保存')
   assert next(x for x in live(p) if x['kind']=='meeting')['profiles'][0]['rows']==3
   assert next(x for x in live(p) if x['kind']=='task')['date']==str(date.today()+timedelta(days=7-date.today().weekday()))
   print('PASS R05 group commit and local missing')
  with session(pw) as p:
   click(p,'设置');click(p,'操作历史')
   shot(p,'history')
   p.locator('.recycle button:enabled').first.click()
   p.wait_for_timeout(650)
   assert next(x for x in live(p) if x['kind']=='meeting')['body']=='周五前核对缺失值'
   assert next(x for x in live(p) if x['kind']=='task')['date']==task['date']
   print('PASS group undo after restart')
   p.keyboard.press('Escape')
   click(p,'筛选');p.get_by_role('combobox',name='项目',exact=True).first.click()
   shot(p,'filter')
   print('PASS filter')
   p.keyboard.press('Escape');p.keyboard.press('Escape')
   click(p,'记录');click(p,'批量整理')
   p.get_by_role('combobox',name='目标项目').click()
   p.get_by_role('option',name='归入新项目').click()
   p.get_by_placeholder('新项目名称').fill('方法研讨')
   p.locator('.organize .cmdRow input').first.check()
   p.locator('.organize .cmdRow input').last.check()
   shot(p,'organize')
   p.locator('.organize footer .primary').click()
   p.locator('.organize').wait_for(state='detached')
   before=live(p)
   assert len([x for x in before if x.get('projectId')])==2
   p.keyboard.press('Control+z')
   p.wait_for_timeout(700)
   assert len(live(p))==3 and not any(x.get('projectId') for x in live(p))
   print('PASS batch project and undo')
 print('DONE')
if __name__=='__main__':test()

def profile(p,endpoint,name='Chat',plain=False,key=''):
 click(p,'设置');click(p,'智能体');click(p,'模型与供应商')
 p.get_by_placeholder('连接名称').fill(name)
 if name in ('Responses','Gemini','Ollama','Anthropic'):
  p.get_by_role('combobox',name='模型协议').click();p.get_by_role('option',name=name,exact=True).click()
 p.get_by_label('完整对话接口').fill(endpoint)
 p.get_by_label('模型 ID',exact=True).fill('fixture')
 if key:p.get_by_label('API Key').fill(key)
 if plain:
  p.locator('.pref3 summary').first.click()
  p.get_by_label('仅文本',exact=False).check()
 click(p,'保存配置');p.get_by_text('已保存连接',exact=True).wait_for()
 if p.get_by_role('button',name='设为默认').count():p.get_by_role('button',name='设为默认').last.click()
 p.keyboard.press('Escape')
