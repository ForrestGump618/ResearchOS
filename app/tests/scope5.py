"""Release checks using the local frontend and disposable mock storage."""
from flow2 import *
def click(s):p.get_by_role("button",name=s,exact=True).first.click()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch()
 p=browser.new_page(viewport={'width':1280,'height':800})
 p.set_default_timeout(3600)
 p.add_init_script(mock)
 p.goto('http://127.0.0.1:'+str(srv.server_port))
 def seed(rows):
  p.evaluate('(items)=>localStorage.snapshot=JSON.stringify({workspaceId:"temp",root:"test",items})',rows)
  p.reload()
  p.locator('.calendarTools').wait_for()
 def row(i,k,t,project=None):
  return dict(id=i,kind=k,title=t,projectId=project,body='合成资料',updatedAt='2026',rev=1,status='todo')
 try:
  p.locator('.calendarTools').wait_for()
  seed([row('ref','reference','综述甲')])
  click('资产库');click('文献')
  p.get_by_text('综述甲',exact=True).first.click()
  assert p.get_by_label('标题',exact=True).input_value()=='综述甲'
  p.keyboard.press('Escape')
  print('PASS T54 literature-only workspace opened without project, dataset or model')
  names=['实验资料','队列随访','计算课题','证据汇编']
  rows=[]
  for i,n in enumerate(names):
   key='p'+str(i)
   rows.extend([row(key,'project',n),row('t'+str(i),'task','核对资料'+str(i),key),row('s'+str(i),'sample','样本甲',key)])
  seed(rows)
  for i,n in enumerate(names):
   click(n)
   p.locator('.boardCard',has_text='核对资料'+str(i)).first.wait_for()
   assert p.locator('.boardCard',has_text='核对资料').count()==1
  click('资产库')
  assert not p.get_by_role('button',name="样本",exact=True).count()
  assert not p.locator('.recordLine',has_text='样本甲').count()
  assert p.evaluate("JSON.parse(localStorage.snapshot).items.filter(t=>t.kind==='sample').length")==4
  print('PASS T52 T17 four project boards, legacy sample records hidden but retained')
 except:
  print(p.locator('body').inner_text()[-520:]);raise
 finally:browser.close();srv.shutdown()
