"""Check only notifications belonging to this temporary test profile."""
from native import *
import hashlib
from datetime import datetime

def registered():
 identifier='ros'+hashlib.sha256(str(temp/'isolated'/'Profile').encode()).hexdigest()[:8]+'00'
 command="""$ErrorActionPreference='Stop'
$n=[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]::CreateToastNotifier('app.researchos.desktop')
@($n.GetScheduledToastNotifications() | Where-Object {$_.Id -eq 'TEST_ID'}).Count"""
 return int(subprocess.check_output(['powershell.exe','-WindowStyle','Hidden','-NoProfile','-Command',command.replace('TEST_ID',identifier)],creationflags=subprocess.CREATE_NO_WINDOW,timeout=15))

with sync_playwright() as pw:
 with session(pw) as p:
  ws=invoke(p,'workspace')['workspaceId']
  k='ros.six.'+ws+'.memory'
  now=datetime.now()+timedelta(minutes=5)
  p.evaluate("""([k,day,t])=>{
    localStorage[k]=JSON.stringify([{id:'qa',text:'核对目录',day,time:t},{id:'qa2',text:'先写编号',include:true}])
    dispatchEvent(new Event('ros-pulse'))
  }""",[k,now.strftime('%Y-%m-%d'),now.strftime('%H:%M')])
  click(p,'记忆与关注')
  p.locator(".dots91 summary").click()
  p.get_by_role('switch',name='后台提醒').click()
  p.locator('.clock91').filter(has_text='系统已接收 1').wait_for(timeout=12000)
  p.wait_for_timeout(2500)
 queued=registered()
 with session(pw) as p:
  assert ws==invoke(p,'workspace')['workspaceId']
  click(p,'记忆与关注')
  if not p.get_by_role('switch',name='后台提醒').is_visible():
   p.locator(".dots91 summary").click()
  toggle=p.get_by_role('switch',name='后台提醒')
  assert toggle.is_checked()
  mem=p.evaluate("k=>JSON.parse(localStorage[k])",k)
  assert [t['text'] for t in mem]==['核对目录','先写编号']
  print('PASS memory and timed reminder after restart')
  toggle.click()
  p.wait_for_timeout(2000)
 assert registered()==0
 print('PASS cancelled from OS queue')
 assert queued==1
 print('PASS queued after process exit')
