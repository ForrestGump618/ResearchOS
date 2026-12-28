from flow2 import *
def click(s):p.get_by_role('button',name=s,exact=True).first.click()
def check(name):
 p.wait_for_timeout(270)
 v=p.locator('[data-modal]').last
 layout=v.evaluate("""e=>[e.clientWidth,e.scrollWidth, ...Array.from(document.querySelectorAll('.pref3,.editorBody,.leafSection,.leafInside,.desk,.leafMenu,.agentInput,.palette')).map(t=>t.scrollWidth-t.clientWidth)]""")
 print(name,layout)
 assert layout[0]>=layout[1]-1 and all(t<3 for t in layout[2:])
 if w==900:shot(p,'narrow-'+name)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=(pw.webkit if "--webkit" in sys.argv else pw.chromium).launch(timeout=15000)
 p=browser.new_page()
 p.set_default_timeout(3200)
 p.add_init_script(mock)
 p.goto('http://127.0.0.1:'+str(srv.server_port))
 try:
  for w,h in [(900,620),(1024,640),(1280,800),(1440,900)]:
   print('width',w)
   p.set_viewport_size({'width':w,'height':h})
   click('新建项目');check('project')
   click('选择项目颜色');check('color');click('项目颜色 2')
   p.get_by_label('标题',exact=True).fill('随访记录'+str(w))
   click('创建项目')
   click('添加到待办');check('task')
   click('添加内容');check('menu')
   click('准备事项');p.get_by_placeholder('添加一项准备',exact=False).fill('整理数据字典')
   p.keyboard.press('Enter');click('准备详情');check('detail')
   click('添加内容');click('等待与跟进');check('waiting')
   p.keyboard.press('Escape');click('放弃修改')
   click('智能工作台');check('assistant');p.keyboard.press('Escape')
   click('设置');click('智能体');check('index')
   for i,n in enumerate(['模型与供应商','MCP 连接','科研技能','上下文与记忆','本机自动化','权限与隐私','使用记录']):
    click(n);check('section'+str(i));p.locator('.leafBack').click()
   p.keyboard.press('Escape')
  p.emulate_media(reduced_motion='reduce')
  click('新建项目')
  assert p.locator('.editor').evaluate('e=>getComputedStyle(e).animationName')=='none'
  print("PASS panel widths and reduced motion")
 except:
  print(p.locator('body').inner_text()[-600:]);shot(p,'failure-views');raise
 finally:browser.close()
