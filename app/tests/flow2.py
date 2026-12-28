from smoke import *
from datetime import date,timedelta
import time,os,sys
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH",str(Path.home()/'AppData/Local/ms-playwright'))
qa=root.parent/'qa6'
qa.mkdir(exist_ok=True)
def shot(p,n):
 p.wait_for_timeout(260);p.screenshot(path=qa/(('wk-' if '--webkit' in sys.argv else '')+n+'.png'))
def run(p):
 p.set_default_timeout(4600)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.add_init_script(mock)
 p.goto("http://127.0.0.1:"+str(srv.server_port),timeout=18000)
 def click(name):p.get_by_role("button",name=name,exact=True).first.click()
 p.locator('.calendarTools').wait_for()
 shot(p,'empty')
 d=date.today()
 monday=d-timedelta(days=d.weekday())
 items=[]
 for i,color in enumerate(['#657d89','#748879','#887792','#9b795f']):
  items.append(dict(id='p'+str(i),kind='project',title=['队列随访','文献讨论','论文写作','课题进展'][i],color=color,rev=1,updatedAt='2026',body=''))
 for i,(j,t,end,k,title) in enumerate([(0,'09:00','10:30',0,'核对随访资料'),(0,'15:00','16:00',2,'图版整理'),(1,'11:00','12:00',1,'方法讨论'),(2,'09:15','10:45',2,'讨论修回意见'),(2,'13:30','15:00',0,'样本清单复核'),(2,'16:00','16:30',3,'研究周报'),(3,'10:00','11:00',1,'文献精读'),(3,'10:30','11:30',2,'组会'),(3,'15:00','16:30',0,'汇总缺失字段'),(4,'14:00','17:00',2,'整理补充材料'),(5,'09:00','09:15',1,'同步'),(6,'10:00','11:30',3,'下周计划'),(6,'14:00','15:30',0,'复核分析结果'),(6,'16:00','17:00',2,'摘要初稿')]):
  items.append(dict(kind='meeting',id=str(i),rev=1,status='done' if i==0 else 'todo',title=title,updatedAt='2026',body='',projectId='p'+str(k),date=str(monday+timedelta(days=j)),time=t,endTime=end))
 items[7]['follow']=str(d+timedelta(days=1))
 p.evaluate('(items)=>localStorage.snapshot=JSON.stringify({workspaceId:"temp",root:"test",items})',items)
 p.reload();p.locator('.clockTile').first.wait_for()
 for w,h in [(1440,900),(1280,800),(1024,640),(900,620)]:
  p.set_viewport_size({'width':w,'height':h})
  shot(p,'week'+str(w))
  print(w,p.evaluate('''()=>Array.from(document.querySelectorAll(".shell,.topbar,#dateBar,.calendarTools")).map(x=>[x.className,x.clientWidth,x.scrollWidth])'''))
  assert p.evaluate('''()=>Array.from(document.querySelectorAll(".clockTile")).every(t=>t.querySelector("b").getBoundingClientRect().y-t.getBoundingClientRect().y<7)''')
 p.set_viewport_size({'width':1440,'height':900})
 p.locator('[aria-label=智能工作台]').hover();p.locator('[role=tooltip]').wait_for();assert p.locator('[role=tooltip]').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(255, 255, 255)';shot(p,'tooltip');click('智能工作台');shot(p,'desk')
 def check_field(s):
  x=p.locator(s).first
  x.focus()
  v=x.evaluate('(el)=>{const c=getComputedStyle(el);return [c.outlineStyle,c.borderTopWidth,c.boxShadow,c.backgroundColor]}')
  print('field',s,v)
  assert v[0]=='none' and v[1]=='0px',v
 check_field('.agentInput textarea')
 click('选择工具');check_field('.toolList input');shot(p,'catalog');p.keyboard.press("Escape")
 click('新建')
 q=p.locator('[data-command]')
 q.fill("明天下午三点组会，提前半小时提醒我")
 check_field("[data-command]")
 shot(p,"capture")
 q.press('Enter')
 p.locator('.capture').wait_for(state='detached')
 print('capture',p.evaluate('JSON.parse(localStorage.snapshot).items.at(-1)'))
 click('新建');q.fill('晚半小时');q.press('Enter')
 p.locator('.capture').wait_for(state='detached')
 assert p.evaluate("JSON.parse(localStorage.snapshot).items.at(-1).time")== '15:30'
 click('设置');click('外观');click('海盐');shot(p,'looks');click('保存外观')
 p.reload();p.locator('.calendarTools').wait_for()
 assert p.evaluate('JSON.parse(localStorage.appearance2).name')=='海盐'
 click("资产库");shot(p,'library')
 click("队列随访")
 p.locator('.rowTabs').get_by_role('button',name='已完成').click()
 q2=p.get_by_label("筛选当前列表")
 q2.focus()
 for w,h in [(1440,900),(1280,800),(1024,640),(900,620)]:
  p.set_viewport_size({'width':w,'height':h})
  p.wait_for_timeout(160)
  stats=p.locator('.rowTabs').evaluate("""e=>[e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight,[...e.querySelectorAll('span')].filter(t=>t.clientWidth>0).length,e.parentElement.clientWidth,e.parentElement.scrollWidth]""")
  print('project tabs',w,stats)
  assert stats[0]>=stats[1] and stats[2]>=stats[3] and stats[4]==10 and stats[5]>=stats[6]
  assert q2.evaluate("e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)' && getComputedStyle(e).boxShadow==='none'")
  shot(p,'project'+str(w))
 p.set_viewport_size({'width':1440,'height':900})
 start=time.time()
 p.evaluate('''()=>{let items=Array.from({length:10000},(_,i)=>({kind:'note',id:String(i),rev:1,title:'资料 '+i,body:'演示记录 '+i,updatedAt:'2026'}));localStorage.snapshot=JSON.stringify({workspaceId:'temp',root:'test',items})}''')
 p.reload();p.locator('.calendarTools').wait_for()
 first=time.time();click('全局搜索');q.fill('资料 9999');p.locator('.cmdRow b',has_text='资料 9999').first.wait_for()
 find=time.time();p.keyboard.press('Escape');click('下一页');p.wait_for_timeout(30)
 print('10k mock reload, search with modal, next incl 30ms, JS heap',round(first-start,3),round(find-first,3),round(time.time()-find,3),p.evaluate("performance.memory?.usedJSHeapSize"))
 assert not errors,errors
 print("PASS")
if __name__=='__main__':
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=(pw.webkit if "--webkit" in sys.argv else pw.chromium).launch(timeout=15000)
  p=browser.new_page(viewport={'width':1440,'height':900})
  try:run(p)
  except:
   print(p.locator('body').inner_text()[:1000]);shot(p,'failure')
   raise
  finally:browser.close()

