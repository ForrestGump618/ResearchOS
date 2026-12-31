"""Desktop layout regression. All data stays in this temporary test profile."""

import json
from datetime import date, timedelta
from desktop88 import (
    temp,
    entry,
    commit88,
    prep,
    pickProject,
    nav,
    click,
    expect,
    run88,
)

inspect_js = """()=> {
const shown=e=>{const r=e.getBoundingClientRect(), st=getComputedStyle(e);return r.width>1&&r.height>1&&r.right>0&&r.left<innerWidth&&r.top<innerHeight&&r.bottom>0&&st.visibility==='visible'&&st.opacity!=='0'&& !e.matches('[hidden]')};
const name=e=>[e.tagName,e.className?.toString().slice(0,42),(e.getAttribute('aria-label')||e.innerText||e.title||'').trim().slice(0,14)].join('.');
const errors=[];
const candidates=document.querySelectorAll('button,h1,h2,h3,label,[role=combobox],.row10,.calendarTools,.topbar,.ros-trigger,.plan88,.action10,.aiTop8,.path88,.docScroll8,.calendarLayout,.doc8,.frame10,.scroll10,.main10,.agentInput,.modal,.configRow71,.prefFields,.popover,.forecast89,.forecastHead89,.forecastLine89,.rules89,.ros-menu,.ros-option,.import88,.rules88,.head8');
for(const e of candidates){
 if(!shown(e)||e.closest('[inert],.fold88 .side10,.drawerMask'))continue;
 const s=getComputedStyle(e),r=e.getBoundingClientRect();
 if(e.scrollWidth>e.clientWidth+3 && !['auto','scroll'].includes(s.overflowX) && !['ellipsis'].includes(s.textOverflow) && !e.closest('.documentTabs88') && s.webkitLineClamp==='none')errors.push(['wide',name(e),e.scrollWidth-e.clientWidth]);
 if(e.scrollHeight>e.clientHeight+3 && e.matches('button,h1,h2,h3,[role=combobox]') && !['auto','scroll'].includes(s.overflowY) && s.webkitLineClamp==='none')errors.push(['tall',name(e),e.scrollHeight-e.clientHeight]);
 if(e.matches('button,h1,h2,h3,[role=combobox]') && (r.right>innerWidth+2||r.left < -2) && !e.closest('.scroll,.documentTabs88,.timeRow,.toolbarOverflow'))errors.push(['offscreen',name(e),Math.round(r.right-innerWidth)]);
 if(e.matches('.calendarTools button,.aiTop8 button,.topbar button,.configFoot71 button,.row10>button,.goal88 button,.row10>.ros-select,.calendarTools h2') && !e.closest('.documentTabs88')){
  for(const b of [...e.parentElement.children].slice([...e.parentElement.children].indexOf(e)+1)){
    if(!shown(b)||getComputedStyle(b).position==='absolute')continue;
    const d=b.getBoundingClientRect();
    if(Math.min(d.right,r.right)-Math.max(d.left,r.left)>3 && Math.min(d.bottom,r.bottom)-Math.max(d.top,r.top)>3)errors.push(['overlap',name(e),name(b)]);
  }
 }
}
const dock=document.querySelector(".agentContainer:not([hidden])"),main=document.querySelector(".shell>main");
if(dock&&main&&shown(main)&&shown(dock)&&main.getBoundingClientRect().right>dock.getBoundingClientRect().left+2)errors.push(["panel overlap"]);
if(document.documentElement.scrollWidth>innerWidth+1)errors.push(['window',document.documentElement.scrollWidth]);
return errors;
}"""


def run(p):
    prep(p)
    proj = entry("project", "纵向随访资料校对与跨课题联合汇报工作小组（模拟记录）")
    pid = proj["id"]
    now = date.today()
    title = "比较两轮入组资料并核对数据字段与汇总报告之间的一致性 · 交叉核验"
    one = entry(
        "task",
        title,
        projectId=pid,
        minutes88=360,
        status="todo",
        dueOn=str(now + timedelta(days=6)),
    )
    two = entry(
        "task",
        "整理阶段报告",
        projectId=pid,
        minutes88=120,
        status="todo",
        dueOn=str(now + timedelta(days=7)),
        plan={"needs": [{"id": one["id"], "gate": "done"}]},
    )
    exp = entry(
        "experiment",
        "晨光随访阶段复核",
        projectId=pid,
        exp10=True,
        number10="EXP-030",
        date=str(now),
        body=title,
    )
    items = [proj, one, two, exp]
    for k in ["reference", "meeting", "paper", "note", "dataset", "method"]:
        items.append(
            entry(
                k,
                title + " " + k,
                projectId=pid,
                body=title * 3,
                tags=["随访", "复核", title[:18]],
                date=str(now),
                doi="10.1001/qa.89" if k == "reference" else None,
            )
        )
    for at in ["10:00", "10:15", "13:30"]:
        items.append(
            entry(
                "task",
                title + at,
                projectId=pid,
                date=str(now),
                time=at,
                endTime="11:30" if at.startswith("10") else "15:00",
                status="todo",
            )
        )
    commit88(p, items)
    pickProject(p, proj["title"])
    audits = {}

    def button(s):
        return p.get_by_role("button", name=s, exact=True).first

    def sample(page, widths=(1440, 1080, 900, 720, 600), capture=()):
        for w in widths:
            h = 890 if w > 1000 else 708
            p.set_viewport_size({"width": w, "height": h})
            p.mouse.move(w - 70, h - 68)
            p.wait_for_timeout(390)
            k = page + "-" + str(w)
            errors = p.evaluate(inspect_js)
            if page in ("month", "year"):
                offset = p.evaluate("""() => {
                const grid=document.querySelector('.monthGrid,.yearGrid')
                return grid.getBoundingClientRect().left+parseFloat(getComputedStyle(grid).paddingLeft)-document.querySelector('.calendarTools h2').getBoundingClientRect().left
                }""")
                print("GUTTER", k, round(offset, 2))
                if abs(offset) > 1:
                    errors.append("unequal calendar gutter")
            audits[k] = errors
            if errors:
                print(k, len(errors), str(errors[:2])[:196], flush=True)
            if w in capture:
                p.screenshot(path=temp / (k + ".png"), scale="css")
        (temp / "layout.json").write_text(
            json.dumps(audits, ensure_ascii=False, indent=1), encoding="utf8"
        )
        p.set_viewport_size({"width": 1440, "height": 890})
        p.wait_for_timeout(340)

    def menu(name, key, limit):
        click(p, name)
        box = p.locator(".popover:has(.switchMenu89)")
        box.wait_for()
        p.wait_for_timeout(255)
        rect = box.bounding_box()
        starts = box.locator("button span").evaluate_all(
            "xs=>xs.map(x=>x.getBoundingClientRect().x)"
        )
        print(
            "MENU",
            key,
            round(rect["width"]),
            len(starts),
            max(starts) - min(starts),
            flush=True,
        )
        assert (
            94 <= rect["width"] <= limit
            and max(starts) - min(starts) < 1
            and len(starts) >= 4
        )
        assert box.locator("button[aria-pressed=true]").count() == 1
        box.screenshot(path=temp / (key + "-menu.png"), scale="css")
        p.screenshot(path=temp / (key + ".png"), scale="css")
        audits[key] = p.evaluate(inspect_js)
        p.keyboard.press("Escape")
        box.wait_for(state="hidden")

    nav(p, "总览")
    sample("overview", capture=(1440, 720))
    nav(p, "日程与任务")
    sample("tasks", capture=(720,))
    click(p, "切换工作视图")
    click(p, "日历")
    sample("calendar", capture=(1440, 1080, 900, 720, 600))
    menu("切换时间跨度", "span", 120)
    menu("切换工作视图", "views", 154)
    for mode, key in [("月", "month"), ("年", "year"), ("日", "day"), ("周", "week")]:
        click(p, "切换时间跨度")
        p.locator(".popover").get_by_role("button", name=mode, exact=True).click()
        p.wait_for_timeout(250)
        if key != "week":
            sample(key, (1280, 780, 560), (560,))
    click(p, "智能工作台")
    sample(
        "side",
        (1440, 1180, 990, 900, 800, 760, 720, 560),
        (1180, 990, 800, 760, 720, 560),
    )
    click(p, "智能工作台")
    click(p, "切换工作视图")
    click(p, "计划")
    sample("plan", capture=(1440, 720, 600))
    click(p, "工期预测")
    sample("forecast", (1440, 1000, 720, 600, 500), (1440, 600, 500))
    click(p, "工期预测")
    p.get_by_role("combobox", name="计划周期").click()
    box = p.locator(".ros-menu:visible").first
    box.wait_for()
    p.wait_for_timeout(210)
    box.screenshot(path=temp / "period-menu.png", scale="css")
    print("MENU period", box.bounding_box()["width"])
    p.keyboard.press("Escape")
    for name, key in [
        ("收集箱", "inbox"),
        ("实验", "experiments"),
        ("数据", "files"),
        ("会议与汇报", "meeting"),
        ("写作", "writing"),
        ("文献", "papers"),
    ]:
        nav(p, name)
        sample(key, widths=(1440, 1080, 900, 720, 600, 520), capture=(720, 520))
    click(p, "按标签筛选")
    sample("tags", (1200, 600), (600,))
    p.keyboard.press("Escape")
    click(p, "添加文献")
    sample("import", (1280, 720, 560), (560,))
    p.keyboard.press("Escape")
    click(p, "设置")
    click(p, "智能体")
    click(p, "模型与供应商")
    sample("connections", (1440, 1024, 720, 600, 520), (1440, 600))
    print(
        "STATES",
        len(audits),
        "flagged",
        sum(bool(v) for v in audits.values()),
        flush=True,
    )


if __name__ == "__main__":
    run88(run)
