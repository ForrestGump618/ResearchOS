# Runs against dist using an in-memory IPC double for isolated layout and keyboard checks.
from pathlib import Path
from playwright.sync_api import sync_playwright
import http.server,threading,functools,json
root=Path(__file__).resolve().parents[1]
qa=root.parent/'qa'
mock="""window.__TAURI_INTERNALS__ = {invoke:async (cmd,args={})=>{
 const snap=JSON.parse(localStorage.snapshot||'{"workspaceId":"temporary","root":"test","items":[]}');
 if(cmd==='commit'){
  for(const x of args.items){let i=snap.items.findIndex(t=>t.id===x.id);x.rev++;if(i<0)snap.items.push(x);else snap.items[i]=x}
  localStorage.snapshot=JSON.stringify(snap)
 }
 if(cmd==='history')return snap.items.filter(t=>t.id===args.id)
 if(cmd==='save_avatar')return args.data
 return snap;
}};"""
def snap(page,name):
 page.wait_for_timeout(320);page.screenshot(path=qa/(name+'.png'))
def check(page):
 page.set_default_timeout(3500)
 def b(name):return page.get_by_role('button',name=name,exact=True)
 def click(name):b(name).first.click()
 def title(s):page.get_by_role('textbox',name='标题',exact=True).fill(s)
 page.get_by_role('heading',name='时间轴').wait_for()
 snap(page,'empty')
 click('新建项目')
 title('随访资料复核')
 page.get_by_label('实验看板').check();click('创建')
 page.get_by_role('heading',name='随访资料复核').wait_for()
 click('新建');title('整理影像质控记录');click('创建')
 page.locator('.boardCard').wait_for()
 click('新建');title('核对数据字典');page.get_by_role('combobox',name='活动状态').click();page.get_by_role('option',name='执行中').click();click('创建')
 click('新建');title('等待协作组复核');page.get_by_role('combobox',name='活动状态').click();page.get_by_role('option',name='等待中').click();click('创建')
 page.locator('.boardCard').nth(2).wait_for()
 page.locator('[data-sonner-toast]').last.wait_for(state='detached',timeout=6200)
 snap(page,'board')
 click('时间轴');click('折叠侧栏')
 assert page.locator('.clockTile,.allRow .mini').count()==0
 days=[n.split(' ')[0] for n in page.locator('.plusSlot').evaluate_all('(els)=>els.map(e=>e.getAttribute("aria-label"))')]
 for i,t,name in [(0,'09:00','同步研究计划'),(1,'11:00','整理入组清单'),(2,'14:00','方法讨论'),(3,'09:00','核对原始记录'),(4,'15:00','初稿批注'),(2,'10:00','复核图版'),(6,'13:00','下周排期'),(2,'16:00','组会纪要')]:
  page.locator('[aria-label="'+days[i]+' '+t+' 新建日程"]').click()
  title(name)
  page.locator('input[data-date-type=time]').last.fill(str(int(t[:2])+1).zfill(2)+':30')
  if i%2==0:page.get_by_role('combobox',name='所属项目').click();page.get_by_role('option',name='随访资料复核').click()
  if i==2 and t=='16:00':page.locator('input[data-date-type=date]').last.fill(days[4])
  if i==2 and t=='10:00':page.get_by_role('combobox',name='活动状态').click();page.get_by_role('option',name='执行中').click()
  if i==0:page.get_by_role('combobox',name='活动状态').click();page.get_by_role('option',name='已完成').click()
  click('创建')
  page.locator('[role=dialog]').wait_for(state='detached')
 page.locator('[data-sonner-toast]').last.wait_for(state='detached',timeout=6200)
 page.mouse.move(50,10)
 snap(page,'week')
 click('全局搜索')
 page.locator('[cmdk-input]').fill('字典')
 page.keyboard.press('Escape')
 page.wait_for_timeout(180)
 print('focus restored',page.evaluate("document.activeElement.getAttribute('aria-label')"))
 page.keyboard.press('Control+k')
 page.locator('[cmdk-input]').fill('核对')
 snap(page,'search')
 page.keyboard.press('Enter')
 page.get_by_role('textbox',name='标题',exact=True).wait_for()
 page.keyboard.press('Escape')
 click('月');snap(page,'month')
 click('年');snap(page,'year')
 click('周')
 for w,h in [(1280,800),(1024,640),(900,620)]:
  page.set_viewport_size({'width':w,'height':h})
  if w==1024 and page.locator('.sideDay').count(): click('收起日程')
  snap(page,'week'+str(w))
  print('overflow',w,page.evaluate('[document.body.scrollWidth,document.body.scrollHeight]'))
 page.keyboard.press('Control+n');title('输入法测试')
 snap(page,'new')
 page.keyboard.press('Escape');click('放弃修改')
 click('个人头像');snap(page,'avatar');page.keyboard.press('Escape')
 click('设置');snap(page,'settings')
 print('ok')
if __name__=='__main__':
 qa.mkdir(exist_ok=True)
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  page=browser.new_page(viewport={'width':1440,'height':900})
  page.on('pageerror',lambda e:print('page error',e))
  page.add_init_script(mock)
  page.goto('http://127.0.0.1:'+str(srv.server_port))
  try:check(page)
  except Exception:
   snap(page,'error')
   print(page.locator('body').inner_text()[:650])
   raise
  finally:browser.close()
 srv.shutdown()
