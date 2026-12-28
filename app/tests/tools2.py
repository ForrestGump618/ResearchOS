"""Explicit user confirmation with synthetic questions and loopback replies only."""
from native2 import *
(qa.parent/'qa6').mkdir(exist_ok=True)
import threading,http.server
os.environ["PLAYWRIGHT_BROWSERS_PATH"]=str(Path.home()/'AppData/Local/ms-playwright')
class Server(http.server.BaseHTTPRequestHandler):
 def do_POST(self):
  data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
  prompt=data['messages'][0]['content']
  assert len(data.get('tools',[]))==77
  name=prompt.splitlines()[-1]
  args={'title':name,'kind':'task'}
  obj={'message':{'tool_calls':[{'function':{'name':'record_create','arguments':args}}]},'done':True} if self.path=='/Ollama' else {'choices':[{'delta':{'tool_calls':[{'index':0,'id':'1','function':{'name':'record_create','arguments':json.dumps(args)}}]},'finish_reason':'tool_calls'}]}
  self.send_response(200);self.send_header('Content-Type','application/x-ndjson');self.end_headers();self.wfile.write((json.dumps(obj)+'\n').encode())
def read():return invoke(p,'workspace')['items']
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 with session(pw) as p:
  for n,proto in enumerate(['Chat','Ollama']):
   subject='核对图注 '+str(n)
   profile(p,'http://127.0.0.1:'+str(server.server_port)+'/'+proto,proto)
   click(p,'新建')
   p.locator('[data-command]').fill(subject)
   click(p,'研究助手');click(p,'发送');click(p,'确认发送')
   p.get_by_role('button',name='确认执行 · 1').wait_for()
   assert len(read())==n
   p.screenshot(path=qa.parent/'qa6'/('agent-'+proto+'.png'))
   click(p,'确认执行 · 1');p.locator('.desk summary').first.wait_for();p.keyboard.press('Escape')
   assert any(x['title']==subject and x['kind']=='task' for x in read())
   print('PASS proposal, no write until confirmation, readback',proto)
  click(p,'新建');q=p.locator('[data-command]');q.fill('今天上午九点讨论');q.press('Enter')
  event=p.locator('.clockTile').filter(has_text='讨论').first
  event.wait_for()
  event.drag_to(p.locator('.slot[aria-label*="14:00"]').nth(2))
  p.locator('.clockTile').filter(has_text='14:00').first.wait_for()
  event.focus();p.keyboard.press('Alt+ArrowUp')
  p.locator('.clockTile').filter(has_text='13:45').first.wait_for()
  print('PASS pointer and keyboard movement')
  grip=event.locator('.stretchEnd').bounding_box()
  p.mouse.move(grip['x']+10,grip['y']+2)
  p.mouse.down();p.mouse.move(grip['x']+10,grip['y']+48,steps=10);p.mouse.up()
  p.wait_for_timeout(550)
  assert next(x for x in read() if x['kind']=='meeting')['endTime']>'14:45'
  print('PASS resize')
server.shutdown()
