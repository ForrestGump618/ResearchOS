from flow2 import *
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
q=root.parent/('qa8' if '--webkit' in sys.argv else 'qa7')
q.mkdir(exist_ok=True)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
def run(p):
 errors=[]
 p.set_default_timeout(5000)
 p.on('pageerror',lambda e:(print('error',e),errors.append(str(e))))
 p.on("console",lambda m: print('console',m.text[:250]) if m.type=='error' else None)
 p.add_init_script(mock.replace('x.rev++','x={...x,rev:x.rev+1}').replace('return snap;',"""if(cmd==='ask_model'){window.ask8=args.input.text;return window.reply8 || '## 结果\\n\\n修订第一段。\\n\\n修订第二段。'}return snap;""").replace('for(const x of args.items)','for(let x of args.items)')+"""localStorage['agent.profiles3']=JSON.stringify([{name:'本地回放',protocol:'Chat',endpoint:'http://localhost:17532',model:'qa',budget:12000,textOnly:true}])""")
 p.goto('http://127.0.0.1:'+str(srv.server_port),timeout=22000)
 data=[]
 for i,(kind,title) in enumerate(zip('project task note meeting paper reference method dataset event idea sourcefile task'.split(),['队列随访','核对缺失结局','数据字典','随访方案讨论','结果初稿','Follow-up records in a multicenter cohort','方法修订','基线队列','统计组会','随手记','随访记录表','资料复核实验'])):
  t=dict(kind=kind,title=title,body="## 结果\n\n原始第一段。\n\n原始第二段。",id="a"+str(i),rev=1,createdAt="2026-12-20T10:00:00Z",updatedAt="2026-12-25T10:50:00Z",status="todo",tags=['随访','队列'])
  if i:t.update(projectId="a0")
  if kind in ("task","event"):t.update(date=str(date.today()),time="09:30",endTime="10:00")
  if kind=="event":t.update(parentId="a1")
  if i==11:t.update(activity="实验")
  data.append(t)
 p.evaluate("items=>localStorage.snapshot=JSON.stringify({items,workspaceId:'test',root:'test'})",data)
 p.reload()
 def click(n):p.get_by_role("button",name=n,exact=True).filter(visible=True).first.click()
 def nav(n):p.locator('.rail').get_by_role("button",name=n,exact=True).click()
 def screen(tag):
  p.wait_for_timeout(290)
  p.screenshot(path=q/('8'+tag+'.png'))
 def check(n):
  for w in [740,1024,1440]:
   p.set_viewport_size(dict(width=w,height=620 if w==740 else 850))
   p.wait_for_timeout(150)
   issue=p.evaluate("""()=>[...document.querySelectorAll('.shell,.work8,.topbar,.head8,.stage,.entry8,.data8,.calendar,.overview7,.desk,.deskTabs,.composerActions71,.doc8,.dockAI8,.agentInput,.sheet8,.docCommands8,.tree8,.details8,.aiTop8')].filter(el=>el.clientWidth>0&&el.scrollWidth-el.clientWidth>4).map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
   if issue:print(n,w,issue);errors.append([n,w,issue])
   if w in (740,1440):screen(n+str(w))
  print("checked",n,flush=True)
 try:
  p.locator('.work8').wait_for()
  check("today")
  nav('项目');p.locator(".tree8").get_by_text("队列随访").click();check("overview")
  click('时间线');check('timeline')
  for n in ['文献','任务','日历','数据','写作']:
   nav(n);check(n)
   field=p.locator(".find8 input:visible").first
   if field.count():
    field.focus()
    p.wait_for_timeout(220)
    assert field.evaluate("e=>[e,e.parentElement].every(t=>!getComputedStyle(t).boxShadow.includes('inset'))")
    print('PASS flat search',n)
    if n=='文献':screen('find92')
   if n=="数据":
    p.locator(".tree8 .ros-trigger").click()
    p.locator(".ros-option").first.wait_for()
    screen("choices")
    p.keyboard.press("Escape")
    box=p.get_by_label('全选当前结果',exact=True)
    box.click();assert box.is_checked();screen('checked')
    box.click();assert not box.is_checked()
   if n=="任务":
    click("任务看板")
    p.locator(".tile8").filter(has_text="资料复核实验").click()
    p.locator(".docMeta8 .ros-trigger").first.click()
    screen("phase")
    p.locator(".ros-option").get_by_text("已完成",exact=True).click()
    p.wait_for_timeout(1300)
    assert p.evaluate("JSON.parse(localStorage.snapshot).items.find(x=>x.id=='a11').stage8")=="已完成"
    print("PASS legacy task stage")
    screen("task")

  p.locator('.entry8 .line8').first.click();p.locator('.ProseMirror').wait_for()
  click('智能工作台');p.locator('.desk').wait_for();check('assistant')
  for w in (740,1440):
   p.set_viewport_size(dict(width=w,height=700 if w==740 else 850))
   p.wait_for_timeout(320)
   editor=p.locator('.agentInput').first
   height=editor.bounding_box()['height']
   click('参考范围');p.locator('.scopeMenu92').wait_for()
   screen('scope'+str(w))
   assert abs(editor.bounding_box()['height']-height)<1
   rect=p.locator('.scopeMenu92').bounding_box()
   assert rect['x']>=0 and rect['x']+rect['width']<=w
   click('只看已引用的资料')
   assert p.locator('.scope92').inner_text().strip()=='仅引用'
   click('参考范围');p.locator('.scopeMenu92 button').first.click()
   click('引用资料');p.locator('.pick92').wait_for()
   assert abs(editor.bounding_box()['height']-height)<1
   p.keyboard.press('Escape')
   p.locator('.pick92').wait_for(state='detached')
  print('PASS stable scope and reference picker')
  handle=p.locator('.dockAI8 .resize8').first
  handle.hover()
  screen('grip91')
  assert handle.evaluate("e=>getComputedStyle(e,'::after').height")=='36px'
  assert '_' not in p.locator('.intro91').inner_text()
  print('PASS compact grip and prompts')
  p.locator('textarea[aria-label="任务描述"]').fill("改进结果段落")
  click('发送');p.locator('.result8').wait_for();screen("reply")
  assert '原始第一段' in p.evaluate("window.ask8")
  click("生成修订");p.locator('.review8').wait_for();screen("review")
  def action81(name):return p.locator('.review8').get_by_role('button',name=name,exact=True)
  assert p.locator(".aiTop8").count()==1 and p.locator(".deskTabs").count()==0
  assert p.locator(".progress81").inner_text().strip()=="已处理 0 / 2"
  action81("编辑").first.click()
  text81=p.get_by_label("修改建议",exact=True)
  text81.fill(text81.input_value().replace("第一段","第一段（核对）"))
  action81("完成编辑").first.click()
  action81("采用").first.click()
  assert p.locator(".processed81").count()==1 and p.locator(".hunk8").count()==1
  action81("撤回决定").click()
  assert p.locator(".hunk8").count()==2
  action81("拒绝").last.click()
  assert p.locator(".progress81").inner_text().strip()=="已处理 1 / 2"
  screen("partial81")
  print("PASS review edit, accept, collapse, undo, reject and progress")
  click("应用所选");p.wait_for_timeout(1100)
  text=p.locator('.ProseMirror').inner_text()
  print("RESULT",text)
  assert '原始第二段' in text and '修订第一段（核对）' in text
  click("关闭助手");click("智能工作台");p.locator('.result8').wait_for()
  click("历史")
  click("重命名")
  p.get_by_label("会话名称").fill("核对文稿")
  click("保存名称");click("置顶会话")
  p.get_by_label("搜索会话").fill("核对文稿")
  assert p.locator(".threads8 fieldset").count()==1
  screen("sessions")
  p.locator(".threads8 .grow").first.click()
  click("新建会话");click("历史");p.locator(".threads8 .grow").first.click();p.locator(".result8").wait_for()
  click("全屏");screen("full");click("返回分栏");click("关闭助手")
  p.locator('.ProseMirror p').last.evaluate("""el=>{el.closest('[contenteditable]').focus();const range=new Range();range.selectNodeContents(el);const s=window.getSelection();s.removeAllRanges();s.addRange(range)}""")
  p.wait_for_timeout(170)
  p.get_by_title("问助手",exact=True).first.click()
  p.get_by_label("移除选区").wait_for()
  p.evaluate("window.reply8='建议保留此句。'")
  p.get_by_label("任务描述").fill("替换选区")
  click("发送");p.locator('.result8').last.get_by_role('button',name='替换选区').click()
  wait=p.locator('.review8');wait.wait_for()
  screen('selection')
  click('全部接受')
  p.wait_for_timeout(500)
  assert '建议保留此句' in p.locator('.ProseMirror').inner_text()
  print("PASS selection replace")
  click("关闭助手")
  nav("项目");p.locator(".projectGlass8").get_by_role("button",name="新建项目",exact=True).click()
  p.get_by_label("名称",exact=True).first.fill("新项目")
  click("创建");p.wait_for_timeout(520)
  assert '新项目' in p.locator('.path7').inner_text()
  print("issues",errors);assert not errors
 finally:
  screen("last")
  print(p.locator("body").inner_text()[-420:])
with sync_playwright() as pw:
 b=(pw.webkit if '--webkit' in sys.argv else pw.chromium).launch(timeout=20000)
 try:run(b.new_page(viewport={'width':1440,'height':850}))
 finally:b.close();srv.shutdown()
