from flow2 import *
def click(s):p.get_by_role("button",name=s,exact=True).first.click()
def check(name):
 p.wait_for_timeout(290)
 el=p.locator('[data-modal]').last
 w=el.evaluate("""el=>[el.scrollWidth-el.clientWidth,...Array.from(el.querySelectorAll('.inner6,.box6,.rich6,.editorBody,.chatThread,.send6,.signals6,.bar6,.slot6,.prefFields')).map(n=>n.scrollWidth-n.clientWidth)]""")
 assert max(w)<4,(name,w)
 if width in (900,1440):shot(p,name+str(width))
 print('PASS',name,width,max(w))
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=(pw.webkit if '--webkit' in sys.argv else pw.chromium).launch(timeout=18000)
 p=b.new_page()
 p.set_default_timeout(6000)
 p.add_init_script(mock+"""
 const original=window.__TAURI_INTERNALS__.invoke;
 window.__TAURI_INTERNALS__.invoke=async (cmd,args)=>{
 if(cmd==='radar_search'||cmd==='find_papers'){
 const count=cmd==='find_papers'?4:args.provider==='AI4S'?9:6;
 return {version:"2026",rows:Array.from({length:count},(_,i)=>({id:"demo"+i,title:["小样本下的影像模型评估","跨中心数据中的预测偏差","临床记录的结构化与复核","不同随访时间点的结果比较","多模态数据的缺失与复现","队列研究中的混杂因素","分析软件更新动态","数据口径研讨","数据可视化示例库"][i],type:i<4?"paper":i<6?"preprint":i===8?"repository":"news",source:args.provider||"MED",date:"2026-12-20",doi:"10.0000/fixture"+i}))}}
 return original(cmd,args)}
 """)
 p.goto('http://127.0.0.1:'+str(srv.server_port))
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 try:
  for width,h in [(900,620),(1024,680),(1280,800),(1440,900)]:
   p.set_viewport_size(dict(width=width,height=h))
   p.evaluate("""()=>{localStorage.clear();localStorage.setItem("agent.profiles3",JSON.stringify([{name:"写作助手",protocol:"Chat",endpoint:"https://example.org/v1/chat/completions",model:"demo",budget:8000}]))}""")
   p.reload()
   click('新建项目');p.get_by_label('标题',exact=True).fill('随访研究');click('创建项目')
   click('讨论');click('新建讨论')
   p.get_by_label('正文',exact=True).fill('待整理的分析要点')
   click('标签');p.get_by_label("自定义标签").fill("随访，周报");p.keyboard.press("Enter");click('标签')
   click("关联");check("editor6")
   p.keyboard.press("Escape");click("放弃修改")
   click('文件');click('新建文件');check('file6');p.keyboard.press('Escape')
   click('文献');click('文献雷达');p.get_by_label("追踪关键词").fill('队列研究')
   click('Crossref');click("Europe PMC");click('确认检索并保存')
   p.locator('.signals6').wait_for()
   assert p.locator('.result6').count()==9
   check('radar6')
   p.locator(".signals6 button",has_text="资讯").click()
   assert p.locator('.result6').count()==2
   p.keyboard.press("Escape")
   click('Milo');click('记忆');check("companion6");p.keyboard.press("Escape")
   click('智能工作台');p.get_by_label('任务描述').fill('这周的随访资料还有哪些需要确认？');click('发送')
   p.locator(".send6").wait_for()
   visible=p.locator(".send6").inner_text()
   assert 'https:' not in visible and 'JSON' not in visible and '工作' not in visible and '仅作为' not in visible,visible
   check('send6')
   p.locator('.send6 summary').click()
   assert 'https://example.org' in p.locator('.send6').inner_text()
   p.keyboard.press('Escape')
  assert not errors,errors
  print("PASS six responsive, source grouping and disclosure")
 except:
  print(p.locator('body').inner_text()[-520:]);shot(p,'failure-six');raise
 finally:b.close();srv.shutdown()
