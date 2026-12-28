from native2 import *
requests=[]
class Local(http.server.BaseHTTPRequestHandler):
 def do_POST(self):
  requests.append(self.path)
  self.rfile.read(int(self.headers['Content-Length']))
  self.send_response(429 if self.path=='/limit' else 200)
  self.send_header('Content-Type','text/event-stream');self.end_headers()
  if self.path=='/limit':return
  try:
   self.wfile.write(b'data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')
   self.wfile.flush()
   if self.path=='/stop':
    time.sleep(1)
    self.wfile.write(b'data: [DONE]\n\n')
   if self.path=='/plain':self.wfile.write(b'data: [DONE]\n\n')
  except OSError:pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 with session(pw) as p:
  for flag in ['limit','partial','stop','plain','offline']:
   if flag=='offline':server.shutdown();server.server_close()
   profile(p,'http://127.0.0.1:'+str(server.server_port)+'/'+flag,flag)
   click(p,'智能工作台');p.get_by_label('任务描述').fill('给出建议');click(p,'发送');click(p,'确认发送')
   if flag=='stop':
    p.locator('.leafReview article',has_text='partial').first.wait_for()
    click(p,'停止');p.wait_for_timeout(1200)
    assert not p.locator('.leafReview').count()
   elif flag=='plain':
    p.locator('.turn article').wait_for()
    assert not p.get_by_role('button',name='检查建议').count()
   else:
    p.locator('.desk [role=alert]').wait_for()
    if flag=='limit':assert '429' in p.locator('.desk [role=alert]').inner_text()
   assert not live(p)
   print('PASS error or text without actions',flag)
   p.keyboard.press('Escape')
  click(p,'设置');click(p,'智能体');click(p,'权限与隐私');p.get_by_label('仅在本机处理',exact=False).check();p.keyboard.press('Escape');click(p,'智能工作台');p.get_by_label('任务描述').fill('给出建议');click(p,'发送');p.locator('.desk [role=alert]').wait_for()
  assert not p.get_by_role('button',name='确认发送').count()
  assert requests==['/limit','/partial','/stop','/plain'],requests
  print('PASS local only and no implicit retries')
