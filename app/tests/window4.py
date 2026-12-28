from native import *
import ctypes as c
from ctypes import wintypes as w
if '--old' in sys.argv:shutil.copyfile(root.parent/'qa41/ResearchOS.exe',app)
u=c.windll.user32
u.SetThreadDpiAwarenessContext(c.c_void_p(-4))
u.GetForegroundWindow.restype=w.HWND
u.GetAncestor.restype=w.HWND
u.WindowFromPoint.restype=w.HWND
u.WindowFromPoint.argtypes=[w.POINT]
with sync_playwright() as pw:
 with session(pw) as p:
  if p.get_by_role('button',name='还原窗口').count():click(p,'还原窗口');p.wait_for_timeout(500)
  if '--trial' in sys.argv:p.add_style_tag(content=(root/'src/tide.css').read_text(encoding='utf8'))
  surface=p.locator('.calendarTools>.spacer').first
  print('blank',surface.bounding_box())
  p.locator('.calendarTools h2').dblclick();p.wait_for_timeout(520)
  changed=p.get_by_role('button',name='还原窗口').count()
  print('month heading maximized',changed)
  if changed:
   p.locator('.calendarTools h2').dblclick();p.wait_for_timeout(490)
   assert p.get_by_role('button',name='最大化').count()
  if '--old' not in sys.argv:
   assert changed
   surface.dblclick();p.wait_for_timeout(450)
   assert p.get_by_role('button',name='还原窗口').count()
   surface.dblclick();p.wait_for_timeout(500)
   assert p.get_by_role('button',name='最大化').count()
   print('PASS heading and toolbar double click restore')
  if '--pointer' in sys.argv:
   p.bring_to_front();p.wait_for_timeout(300)
   windows=[]
   @c.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
   def match(h,l):
    title=c.create_unicode_buffer(160);u.GetWindowTextW(h,title,160)
    if title.value=="Research OS" and u.IsWindowVisible(h):windows.append(h)
    return True
   u.EnumWindows(match,0)
   assert len(windows)==1
   hwnd=windows[0]
   def bounds():
    rc=w.RECT();assert u.GetWindowRect(hwnd,c.byref(rc))
    return [rc.left,rc.top,rc.right,rc.bottom]
   buf=c.create_unicode_buffer(160);u.GetWindowTextW(hwnd,buf,160)
   assert buf.value=='Research OS',buf.value
   pid=w.DWORD();u.GetWindowThreadProcessId(hwnd,c.byref(pid))
   kernel=c.windll.kernel32;kernel.OpenProcess.restype=w.HANDLE;process=kernel.OpenProcess(4096,False,pid)
   path=c.create_unicode_buffer(1024);n=w.DWORD(1024)
   assert kernel.QueryFullProcessImageNameW(w.HANDLE(process),0,path,c.byref(n))
   assert Path(path.value).resolve()==app.resolve()
   u.SetWindowPos(hwnd,-1,0,0,0,0,3);u.SetForegroundWindow(hwnd);time.sleep(.4)
   orig=w.POINT();u.GetCursorPos(c.byref(orig))
   before=bounds()
   p.evaluate("""()=>{window.tr=[];for(let ev of ["mousedown","mousemove","mouseup","blur","dblclick"]){window.addEventListener(ev,e=>tr.push([ev,e.target.className,e.clientX,e.clientY,e.buttons,e.screenX,e.screenY]),true)}}""")
   pt=w.POINT(0,0);u.ClientToScreen(hwnd,c.byref(pt))
   b=surface.bounding_box();dpi=p.evaluate('devicePixelRatio')
   x=round(pt.x+(b['x']+b['width']/2)*dpi);y=round(pt.y+(b['y']+b['height']/2)*dpi)
   pressed=False
   try:
    u.SetCursorPos(x,y);time.sleep(.65)
    actual=w.POINT();u.GetCursorPos(c.byref(actual))
    assert (x,y)==(actual.x,actual.y),'pointer in use'
    assert u.GetAncestor(u.WindowFromPoint(w.POINT(x,y)),2)==hwnd
    u.mouse_event(2,0,0,0,0);pressed=True;time.sleep(.1)
    for i in range(1,21):
     u.SetCursorPos(x+i*4,y+i*2);time.sleep(.023)
   finally:
    if pressed:
     u.mouse_event(4,0,0,0,0);time.sleep(.25);u.SetCursorPos(orig.x,orig.y)
   print('events',p.evaluate('tr.slice(0,8)'));print('drag',before,bounds(),[x,y],pt.x,pt.y)
   if '--old' not in sys.argv:
    assert abs(bounds()[0]-before[0])>=25
    print('PASS physical drag')
  if '--old' not in sys.argv:
   click(p,'下一页');click(p,'上一页');click(p,'记录')
   p.locator('.topbar h1').dblclick();p.wait_for_timeout(450)
   assert p.get_by_role('button',name='还原窗口').count()
   click(p,'还原窗口');print('PASS navigation, header and buttons')



