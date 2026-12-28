"""Compact dark mode, long project list and derived dataset tests with local IPC fixtures."""
from flow2 import *
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
q=root.parent/'qa8'
q.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':740,'height':620})
 p.set_default_timeout(5500)
 p.add_init_script(mock.replace('for(const x of args.items)','for(let x of args.items)').replace('x.rev++','x={...x,rev:x.rev+1}').replace('return snap;',"""if(cmd==='read_file')return btoa('ID,base,follow\\nA,3,4\\nB,5,6\\n')
 if(cmd==='store_file'){window.csv8=atob(args.data);return {hash:'newhash',name:args.name,size:30}}
 return snap;"""))
 try:
  p.goto('http://127.0.0.1:'+str(srv.server_port),timeout=18000)
  items=[dict(id='p'+str(i),kind='project',title='研究项目 '+str(i),rev=1,body='',createdAt="2026-12-11",updatedAt='2026-12-23') for i in range(35)]
  items.append(dict(id='f',title='统计数据',kind='dataset',body='',projectId='p1',createdAt="2026-12-23",updatedAt="2026-12-23",rev=1,files=[dict(hash="data8",size=35,name="demo.csv")]))
  p.evaluate("""items=>{localStorage.snapshot=JSON.stringify({items,workspaceId:'test',root:'test'})
   localStorage.appearance2=JSON.stringify({mode:'深色',name:'雾白',paint:['#445761','#fafbfc','#e6eaed'],size:15,font:'系统'})}""",items)
  p.reload()
  p.locator('.projectList8 button').last.scroll_into_view_if_needed()
  assert p.locator('.baseNav').bounding_box()['y']+p.locator('.baseNav').bounding_box()['height']<=620
  print('PASS 35 projects, 740px, 620px')
  p.locator('.rail [aria-label=数据]').click()
  p.locator('.tree8 .ros-trigger').click()
  p.locator('.ros-option').first.wait_for()
  p.wait_for_timeout(230)
  p.screenshot(path=q/'dark8.png')
  p.keyboard.press('Escape')
  p.locator('.dataRow7').first.click()
  p.get_by_role('button',name='demo.csv',exact=False).first.click()
  p.get_by_role("button",name="编辑副本").click()
  p.locator('.derive8 td input').nth(1).fill('12')
  p.get_by_role('button',name='另存数据集',exact=True).click()
  p.wait_for_timeout(700)
  assert '"12"' in p.evaluate('window.csv8')
  assert len([x for x in p.evaluate('JSON.parse(localStorage.snapshot).items') if x['kind']=='dataset'])==2
  print("PASS derived dataset saved and source retained")
 finally:
  print(p.locator('body').inner_text()[-390:]);p.screenshot(path=q/'more8.png')
  b.close();srv.shutdown()
