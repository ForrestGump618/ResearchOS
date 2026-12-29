"""Built UI test. Use Python Playwright and a built app/dist. No native workspace or external network."""
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, unquote
import re
import sys
from playwright.sync_api import sync_playwright

DIST = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1] / "dist"
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
SETUP = r"""
const today = '2027-01-04', tomorrow = '2027-01-05';
const project = 'demo';
const make = (id, kind, title, values) => ({
  id, kind, title, rev: 1, body: '', status: 'todo',
  createdAt: '2027-01-03T01:00:00Z', updatedAt: '2027-01-03T01:00:00Z', ...values
});
const file = {name:'cohort.csv',hash:'a'.repeat(64),size:10};
const snapshot = {root:'simulation',workspaceId:project,items:[
  make('meeting','meeting','组会',{date:tomorrow,time:'10:00',endTime:'11:00'}),
  make('late','task','核对样本',{dueOn:today}),
  make('note','note','会议资料',{}),
  make('alarm','task','很长的到期通知标题'.repeat(12),{remindAt:today+'T08:00'}),
  ...['dataset','analysis','run','run'].map((kind,i)=>make('data'+i,kind,'来源'+i,{files:[file]})),
]};
localStorage['agent.profiles3']=JSON.stringify([{name:'QA',model:'fixture',endpoint:'http://localhost',protocol:'Chat',budget:32000}]);
localStorage['ros.link10.demo']=JSON.stringify([{id:'grant',root:'QA'}]);
localStorage['ros.six.demo.memory']=JSON.stringify([{id:'m',text:'分析前复核数据版本',at:Date.now()}]);
window.checkedModes=[];
window.__TAURI_INTERNALS__ = {
  invoke:async(cmd,args={})=>{
    if(cmd==='workspace')return structuredClone(snapshot);
    if(cmd==='ask_model'){
      const rows=JSON.parse(args.input.text.split('\n').at(-1)).records;
      const source=title=>rows.find(r=>r.title===title).source;
      return JSON.stringify([
        {source:source('会议资料'),date:tomorrow,title:'校对会议记录',reason:'组会复核',time:'10:15',endTime:'10:45'},
        {source:source('核对样本'),date:tomorrow,title:'核对登记表',reason:'提交前核对',time:'13:00',endTime:'13:30'}
      ]);
    }
    if(cmd==='commit'){
      for (const item of args.items) {
        const saved={...item,rev:item.rev+1,updatedAt:new Date().toISOString()};
        snapshot.items.unshift(saved);
      }
      return structuredClone(snapshot);
    }
    if(cmd==='read_file')return btoa('x,y\n10,20\n');
    if(cmd==='index_links'){
      window.checkedModes.push(args.mode)
      return {root:'QA',id:'grant',files:[],skipped:0,missing:[]}
    }
    if(cmd==='history')return [];
    return null;
  }
};
window.qaRows=()=>structuredClone(snapshot.items);
"""


def route_asset(route):
    url = urlsplit(route.request.url)
    path = (DIST / (unquote(url.path).lstrip("/") or "index.html")).resolve()
    if url.hostname == "127.0.0.1" and DIST in path.parents and path.is_file():
        route.fulfill(path=path)
    else:
        route.abort()


def run(page):
    page.set_default_timeout(8000)
    page.clock.set_fixed_time(datetime(2027,1,4,0,30,tzinfo=timezone.utc))
    page.route("**/*", route_asset)
    page.add_init_script(SETUP)
    page.goto("http://127.0.0.1/")
    button=lambda label:page.get_by_role("button",name=label,exact=True).first
    page.locator(".alarm").wait_for()
    button("日程与任务").click()
    for width in (1440,1024,740):
        page.set_viewport_size({"width":width,"height":820})
        for name in ("看板","日历","时间线"):
            b=button(name)
            b.wait_for()
            assert b.evaluate("""e=>{const b=e.getBoundingClientRect();
              return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}"""),(width,name)
    button("日历").click()
    assert page.locator(".alarm").is_visible()
    print("PASS U02 No tab occluded by alarm at 1440, 1024 or 740 px")
    page.set_viewport_size({"width":1440,"height":860})
    page.locator(".pulse6").click()
    button("生成计划").click()
    card=page.locator(".miloStep")
    overlap=card.filter(has_text="校对会议记录")
    late=card.filter(has_text="核对登记表")
    overlap.get_by_text(re.compile("备选 11:00")).first.wait_for()
    assert page.locator(".miloPanel100 .inner6").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    assert "晚于截止日" in late.inner_text()
    assert card.get_by_role("button",name="排入日历",exact=True).count()==0
    overlap.get_by_role("button",name=re.compile("排入备选时段")).click()
    overlap.get_by_text("刚刚已安排",exact=True).wait_for()
    assert not page.locator(".changed92").count()
    late.get_by_role("button",name=re.compile("提前至")).click()
    late.get_by_text("刚刚已安排",exact=True).wait_for()
    assert not page.locator(".changed92").count()
    events=page.evaluate("qaRows().filter(x=>x.kind==='event').map(x=>[x.date,x.time,x.endTime])")
    assert sorted(events)==[["2027-01-04","13:00","13:30"],["2027-01-05","11:00","11:30"]],events
    print("PASS M01 M02 U09 Alternative times accepted without self-invalidating the plan")
    button("足迹").click()
    assert page.locator(".miloPanel100 .inner6").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    button("记忆").click()
    include=page.get_by_role("switch",name="用于助手")
    include.focus()
    page.keyboard.press("Space")
    assert include.is_checked()
    button("更多记忆操作").click()
    button("转为任务").wait_for()
    button("忘记此条").wait_for()
    page.keyboard.press("Escape")
    assert include.is_visible()
    print("PASS Milo long-title layout, memory switch and actions menu")
    page.keyboard.press("Escape")
    button("数据").click()
    page.locator(".file10").first.wait_for()
    assert page.locator(".file10").count()==1
    page.set_viewport_size({"width":740,"height":820})
    name=page.locator(".file10 .fileName10 strong")
    assert name.evaluate("e=>e.clientWidth>=130 && e.clientHeight<50")
    check=page.locator(".file10 .filePick100")
    check.focus()
    page.keyboard.press("Space")
    assert check.get_attribute("aria-pressed")=="true"
    button("取消选择").click()
    assert check.get_attribute("aria-pressed")=="false"
    page.set_viewport_size({"width":1440,"height":860})
    button("更多数据操作").click()
    button("从目录建项目").wait_for()
    page.keyboard.press("Escape")
    button("完整验算").click()
    page.wait_for_function("window.checkedModes.includes('verify')")
    button("4 个用途").click()
    assert page.locator(".provenance10").get_by_role("button",name="打开记录").count()==4
    assert button("用这份数据提问").is_visible()
    page.locator(".file10").get_by_role("button",name="分析",exact=True).click()
    page.locator(".dl-lab").first.wait_for()
    created=page.evaluate("qaRows().find(v=>v.kind==='analysis' && v.lab)")
    assert created["origin"]["id"]=="data0" and created["lab"]["source"]["hash"]=="a"*64
    assert "run" not in created
    print("PASS W02 W03 W04 U10 Folder action, verify route, four uses and existing-input analysis")


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=str(EDGE) if EDGE.exists() else None)
        page=browser.new_page(viewport={"width":1440,"height":860},timezone_id="Asia/Shanghai")
        failures=[]
        page.on("pageerror",lambda e:failures.append(str(e)))
        try:
            run(page)
            assert not failures,failures
        except Exception:
            print(failures)
            print(page.locator("body").inner_text()[:1200])
            raise
        finally:
            browser.close()
