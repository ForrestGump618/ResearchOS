"""Isolated WebView2 profile. No credentials or network services required."""
from native import *
import ctypes
from ctypes import wintypes
def main_visible():
 u,k=ctypes.windll.user32,ctypes.windll.kernel32
 found=[]
 @ctypes.WINFUNCTYPE(wintypes.BOOL,wintypes.HWND,wintypes.LPARAM)
 def check(h,p):
  s=ctypes.create_unicode_buffer(512)
  u.GetWindowTextW(h,s,512)
  if s.value!='Research OS':return True
  pid=wintypes.DWORD()
  u.GetWindowThreadProcessId(h,ctypes.byref(pid))
  handle=k.OpenProcess(0x1000,0,pid.value)
  if handle:
   path=ctypes.create_unicode_buffer(2048);size=wintypes.DWORD(2048)
   if k.QueryFullProcessImageNameW(handle,0,path,ctypes.byref(size)) and path.value.lower()==str(app).lower():found.append(bool(u.IsWindowVisible(h)))
   k.CloseHandle(handle)
  return True
 u.EnumWindows(check,0)
 assert found
 return any(found)
from datetime import datetime
def main(p):
 p.set_default_timeout(10000)
 ws=invoke(p,'workspace')['workspaceId']
 click(p,'Milo')
 p.locator(".dots91 > details > summary").click()
 toggle=p.get_by_role('switch',name='后台提醒')
 toggle.click()
 p.locator('.clock91').filter(has_text='托盘').wait_for()
 print('PASS enabled',p.locator('.clock91').inner_text())
 now=datetime.now()+timedelta(minutes=1,seconds=8)
 p.evaluate("""([k,day,t])=>{
 localStorage[k]=JSON.stringify([{id:'qa',text:'核对目录',day,time:t}])
 dispatchEvent(new Event('ros-pulse'))
 }""",["ros.six."+ws+".memory",now.strftime("%Y-%m-%d"),now.strftime("%H:%M")])
 p.locator('.clock91').filter(has_text='已排期 1').wait_for()
 print('PASS queued',p.locator('.clock91').inner_text())
 p.screenshot(path=root.parent/"qa11/clock.png")
 p.keyboard.press('Escape')
 p.wait_for_timeout(300)
 assert main_visible()
 click(p,'关闭窗口')
 p.wait_for_timeout(1200)
 assert not p.is_closed()
 assert not main_visible()
 print("PASS tray")
 for _ in range(100):
  p.wait_for_timeout(1000)
  if any(x!=p and x.locator('.notice91').count() for x in p.context.pages):break
  if p.evaluate("new Date().getTime()")>now.timestamp()*1000+12000:break
 alerts=[x for x in p.context.pages if x!=p and x.locator('.notice91').count()]
 if alerts:
  alerts[0].locator('.notice91 button').first.click()
  p.wait_for_timeout(1200)
  assert main_visible()
  print("PASS timed popup and reopen")
 else:
  print("No fallback popup, checking scheduler")
  receipt=invoke(p,"dots_clock",workspaceId=ws,enabled=True,times=[int(time.time())+75])
  print(receipt)
  assert receipt['system']==1
  print("PASS OS handoff only")
 receipt=invoke(p,"dots_clock",workspaceId=ws,enabled=False,times=[])
 assert receipt==dict(system=0,enabled=False,queued=0)
 print('PASS disable')
with sync_playwright() as pw:
 with session(pw) as p:main(p)
