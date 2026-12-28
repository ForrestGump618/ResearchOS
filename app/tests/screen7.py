"""Responsive layout checks against production assets with simulated data."""
from flow2 import *
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
q=root.parent/'qa7'
q.mkdir(exist_ok=True)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
prefix='wk' if '--webkit' in sys.argv else 'sc'
def run7(p):
    problems=[]
    p.on('pageerror',lambda e:problems.append(str(e)))
    p.set_default_timeout(4000)
    p.add_init_script(mock)
    p.goto('http://127.0.0.1:'+str(srv.server_port))
    p.locator('.calendarTools').wait_for()
    data=[]
    for i,(kind,name) in enumerate(zip("project task note meeting paper reference method dataset event idea sourcefile".split(),["随访研究 · 肿瘤浸润与临床结局的纵向分析","核对缺失结局和最近一次随访的日期","数据字典","讨论随访方案","结果初稿","A longitudinal study of treatment outcomes and follow-up records in a multicenter cohort","方法修订","基线队列","统计组会","随手记","随访记录表"])):
        t=dict(kind=kind,title=name,body="用于布局复查的模拟记录",id="a"+str(i),rev=1,createdAt="2026-12-20T10:00:00Z",updatedAt="2026-12-25T10:50:00Z",status="todo",tags=['随访','队列'])
        if i:t.update(projectId="a0")
        if kind in ("task","event"):t.update(date=str(date.today()),time="09:30",endTime="10:00")
        if kind=="event":t.update(parentId="a1")
        data.append(t)
    p.evaluate("items=>localStorage.snapshot=JSON.stringify({items,workspaceId:'test',root:'test'})",data)
    p.reload()
    def click(n):p.get_by_role("button",name=n,exact=True).first.click()
    def check(n):
        for w in [740,900,1024,1280,1440]:
            p.set_viewport_size({"width":w,"height":620 if w<1000 else 760})
            p.wait_for_timeout(310 if w==740 else 120)
            issue=p.evaluate("""()=>[...document.querySelectorAll('.shell,.topbar,.toolbar,.rowTabs,.stage,.pageTitle7,.listTop,.grid7,.library,.calendar,.overview7,.agenda7,.explore7,.cols7,.ganttTools,.board,.boardCard,.modal,.agentInput,.inner6,.desk,.pref3,.rich6,.bar6,.slot6,.box6,.settings,.results7,.t-tabs,.recordLine,.dayLine7,.calendarPane')].filter(el=>el.clientWidth>0&&el.scrollWidth-el.clientWidth>3).map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
            if issue:print(n,w,issue);problems.append([n,w,issue])
            if w in (740,900) and prefix=='sc':p.screenshot(path=q/(prefix+n+str(w)+'.png'))
        print('checked',n)
    check('agenda')
    for n,tag in zip("日周月年",["day","week","month","year"]):
        click(n);check(tag)
    click("清单")
    p.locator(".projectList button").first.click()
    check('summary')
    for t,n in zip(['看板','甘特图','收集箱','讨论','数据集','文件','文献','论文','方法'],['board','gantt','inbox','discuss','data','files','papers','paper','methods']):
        click(t);check(n)
        if t=='讨论':
            click('新建讨论');check('edit');p.keyboard.press("Escape")
    click('资产库');check('assets')
    click('文献');check('refs')
    click('探索');check('explore')
    click('记录');check('notes')
    click('智能工作台');p.locator(".desk").wait_for();check('agent');p.keyboard.press("Escape")
    click('设置');check('settings');click('智能体');check('models');p.keyboard.press("Escape")
    print('issues',problems)
    assert not problems
with sync_playwright() as pw:
    engine=pw.webkit if "--webkit" in sys.argv else pw.chromium
    b=engine.launch(timeout=18000)
    print(prefix,b.version)
    try:run7(b.new_page(viewport={'width':1440,'height':900}))
    finally:b.close();srv.shutdown()
