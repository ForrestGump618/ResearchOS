"""WebView2 integration harness. Only launches an isolated copy of this project."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil,tempfile,time,os,subprocess,sys,contextlib,json,socket,urllib.request
from datetime import date,timedelta
root=Path(__file__).resolve().parents[1]
qa=root.parent/'qa'
qa.mkdir(exist_ok=True)
temp=Path(tempfile.mkdtemp(prefix='desktop-',dir=qa))
app=temp/'ResearchOS.exe'
shutil.copy2(root.parent/'qa11/release114/research-os.exe' if '--nsis114' in sys.argv else root.parent/'qa11/installer/research-os.exe' if '--nsis11' in sys.argv else root.parent/'qa10/installer/research-os.exe' if '--nsis10' in sys.argv else root.parent/'qa92/installer/research-os.exe' if '--nsis8' in sys.argv else qa/'installer/research-os.exe' if '--from-installer' in sys.argv else root/'src-tauri/target/release/research-os.exe',app)
def snap(p,name):
 p.wait_for_timeout(260)
 p.screenshot(path=qa/('native-'+name+'.png'))
@contextlib.contextmanager
def session(pw):
 s=socket.socket()
 s.bind(('127.0.0.1',0));port=s.getsockname()[1];s.close()
 env=os.environ.copy();env.update(RESEARCH_OS_HOME=str(temp/'isolated'),WEBVIEW2_USER_DATA_FOLDER=str(temp/'browser'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port='+str(port)+' --remote-debugging-address=127.0.0.1'+(' --force-device-scale-factor=1.25' if '--125' in sys.argv else ''))
 if "--meeting11" in sys.argv:env.update(RESEARCH_OS_TEST_MEETING="isolated")
 proc=subprocess.Popen([str(app)],env=env,cwd=temp)
 try:
  url=f'http://127.0.0.1:{port}';opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
  for i in range(60):
   if proc.poll()!=None:raise RuntimeError(('App terminated',proc.returncode))
   try:
    if json.load(opener.open(url+'/json/list',timeout=.6)):break
   except Exception:pass
   time.sleep(.25)
  else:raise RuntimeError('WebView2 timeout')
  browser=pw.chromium.connect_over_cdp(url,timeout=6000)
  pages=browser.contexts[0].pages
  p=pages[0];p.set_default_timeout(5000)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m: print('console',m.text[:220]) if m.type=='error' else None)
  try:
   p.locator('.work8,.calendarTools,.calendar .toolbar').first.wait_for(timeout=12000)
   print('ready',p.url,p.evaluate('[innerWidth,innerHeight,devicePixelRatio]'))
   yield p
   assert not errors,errors
  except:
   print('errors',errors,p.locator('body').inner_text()[:1400]);snap(p,'failure');raise
  finally:browser.close()
 finally:
  if proc.poll() is None:proc.terminate();proc.wait(8)

def invoke(p,cmd,**args):return p.evaluate('(params)=>window.__TAURI_INTERNALS__.invoke(params[0],params[1])',[cmd,args])
def click(p,name):p.get_by_role('button',name=name,exact=True).first.click()
def title(p,text):p.get_by_role('textbox',name='标题',exact=True).fill(text)
def finish(p,name='创建'):
 click(p,name);p.locator('[data-modal]').wait_for(state='detached')
def find(p,q):
 click(p,'全局搜索');p.locator('[cmdk-input]').fill(q);p.locator('[cmdk-item]').first.click()
def run():
 with sync_playwright() as pw:
  with session(pw) as p:
   assert invoke(p,'workspace')['items']==[]
   import sqlite3
   index=temp/'isolated/Workspace/.researchos/index.sqlite'
   assert index.exists()
   db=sqlite3.connect(str(index));assert db.execute('select count(*) from docs').fetchone()[0]==0;db.close()
   print('PASS empty SQLite index at startup')
   snap(p,'empty')
   click(p,'最大化');p.get_by_role('button',name='还原窗口',exact=True).wait_for();click(p,'还原窗口')
   p.get_by_role('button',name='最大化',exact=True).wait_for()
   print('PASS custom desktop titlebar maximize and restore')
   click(p,'个人头像');click(p,'选择小猫头像')
   p.get_by_role('button',name='保存',exact=True).click()
   p.locator('.profile img').wait_for()
   firstAvatar=invoke(p,'workspace')['avatar']
   assert firstAvatar.startswith('data:image/png;base64,')
   print('PASS local portrait 1')
   click(p,'新建项目');title(p,'影像队列复核');p.get_by_label('实验看板').check();finish(p)
   click(p,'新建');title(p,'采集记录归档');p.get_by_label('正文',exact=True).fill('## 观察\n\n数据字典待复核')
   click(p,'准备与排程');snap(p,'planning');finish(p)
   p.locator('.boardCard').wait_for()
   click(p,'时间轴');assert p.locator('.clockTile,.allRow .mini').count()==0
   click(p,'折叠侧栏')
   click(p,'新建');title(p,'检查正文');p.get_by_label('正文',exact=True).fill('第一版');finish(p)
   p.locator('.agendaItem .go').first.click();p.get_by_label('正文',exact=True).fill('本机草稿')
   records=temp/'isolated/Workspace/Records'
   docs=list(records.rglob('*.md'));assert len(docs)==3
   doc=next(f for f in docs if '第一版' in f.read_text(encoding='utf8'))
   doc.write_text(doc.read_text(encoding='utf8').replace('第一版','外部修订'),encoding='utf8')
   click(p,'保存');p.get_by_text('磁盘版本已变更').wait_for()
   assert '外部修订' in doc.read_text(encoding='utf8')
   snap(p,'conflict');click(p,'合并正文后编辑');finish(p,'保存')
   assert '外部修订' in doc.read_text(encoding='utf8') and '本机草稿' in doc.read_text(encoding='utf8')
   print('PASS empty, project, untimed experiment, Markdown, external edit conflict, merge')
   click(p,'完成');p.locator('.agendaItem.closed').wait_for()
   p.locator('[data-sonner-toast]').filter(has_text='已完成').get_by_text('撤销').first.click()
   p.locator('.agendaItem.closed').wait_for(state='detached')
   find(p,'检查正文');click(p,'历史版本');p.locator('.compare').wait_for();snap(p,'history')
   p.keyboard.press('Escape')
   print('PASS complete, undo, search, version review')
   click(p,'新建');click(p,'更多');click(p,'会议');title(p,'工作例会');p.get_by_label('正文',exact=True).fill('核对随访窗口');finish(p)
   for i in range(2):
    find(p,'工作例会');click(p,'转为任务')
    if not i:finish(p)
    else:p.keyboard.press('Escape')
   assert len([x for x in invoke(p,'workspace')['items'] if x['kind']=='task'])==1
   print('PASS deduplicate meeting actions')
   click(p,'新建');click(p,'更多');click(p,'数据集');title(p,'独立观测');finish(p,'创建并打开')
   p.locator('.dl-drop input').set_input_files({'name':'observations.csv','mimeType':'text/csv','buffer':b'id,group,value\nx1,A,2\nx2,B,4\nx1,A,5\nx3,B,0\n'})
   p.locator('.dl-settings').wait_for()
   for index,value in [(0,'2'),(1,'0'),(2,'1')]:p.locator('.dl-settings select').nth(index).select_option(value)
   p.locator('.dl-settings input').first.fill('mm')
   snap(p,'analysis')
   print('DataLab',p.locator('.dl-lab').inner_text()[:750])
   p.locator('.dl-lab button').filter(has_text='运行并冻结').first.click()
   p.get_by_role('button',name='本机复算',exact=True).wait_for()
   print('PASS data import, mapping, run, content hashing')
   snap(p,'result')
   click(p,'时间轴')
   click(p,'新建');title(p,'尚未确认的草稿')
   p.get_by_label('正文',exact=True).fill('异常退出后仍可查看')
   p.get_by_text('草稿已保存',exact=True).wait_for()
  with session(pw) as p:
   workspace=invoke(p,'workspace')
   assert any(x['kind']=='run' for x in workspace['items'])
   assert any('外部修订' in x['body'] and '本机草稿' in x['body'] for x in workspace['items'])
   print('PASS restart',len(workspace['items']))
   assert workspace['avatar']==firstAvatar
   click(p,'草稿 1');click(p,'继续编辑')
   assert p.get_by_label('正文',exact=True).input_value()=='异常退出后仍可查看'
   finish(p)
   assert not invoke(p,'drafts',workspaceId=workspace['workspaceId'])
   print('PASS draft persists, recovers and clears on commit')
   click(p,'个人头像');click(p,'选择星环头像')
   p.wait_for_timeout(250)
   click(p,'保存');p.locator('[data-modal]').wait_for(state='detached')
   secondAvatar=invoke(p,'workspace')['avatar'];assert firstAvatar!=secondAvatar
   print('PASS local portrait 2')
   click(p,'全局搜索');p.locator('[cmdk-input]').fill('独立观测')
   p.locator('[cmdk-item]').filter(has_text='描述统计').first.click()
   click(p,'本机复算')
   p.get_by_text('本机复算与原结果一致',exact=True).wait_for()
   print('PASS reload original table and recompute after restart')
   click(p,'时间轴')
   keys=p.locator('.plusSlot').evaluate_all('(els)=>els.map(el=>el.getAttribute("aria-label").split(" ")[0])')
   p.locator('[aria-label="'+keys[1]+' 10:00 新建日程"]').click()
   title(p,'移动计划')
   p.locator('.ros-trigger').first.click();p.locator('.ros-option').filter(has_text='影像队列复核').click()
   p.locator('input[data-date-type=date]').first.click();p.locator('.ros-date-float').wait_for()
   snap(p,'date');p.keyboard.press('Escape')
   p.locator('input[data-date-type=time]').last.fill('11:30')
   finish(p);event=p.locator('.clockTile').filter(has_text='移动计划').first
   event.wait_for()
   event.drag_to(p.locator('[aria-label="'+keys[3]+' 14:00 新建日程"]'))
   p.locator('.clockTile').filter(has_text='14:00').wait_for()
   event.focus();p.keyboard.press('Alt+ArrowUp')
   p.locator('.clockTile').filter(has_text='13:45').wait_for()
   print('PASS date popup, custom select, calendar drag and keyboard movement')
  with session(pw) as p:
   assert invoke(p,'workspace')['avatar']==secondAvatar
   print('PASS both portraits across restart')
   print('DONE')
if __name__=='__main__':run()
