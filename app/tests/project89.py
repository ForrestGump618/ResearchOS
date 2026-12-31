"""Native forecast and calendar integration check with disposable project data."""

from datetime import date, timedelta
from desktop88 import (
    click,
    pickProject,
    entry,
    commit88,
    rows,
    expect,
    nav,
    stamp,
    run88,
)


def run(p):
    project = entry("project", "晨光 · 联合随访资料复核")
    pid = project["id"]
    start = date.today() + timedelta(days=7 - date.today().weekday())
    mon = str(start)
    tue = str(start + timedelta(days=1))
    thu = str(start + timedelta(days=3))
    fri = str(start + timedelta(days=4))
    first = entry(
        "task", "核对原始表", projectId=pid, minutes88=180, date=mon, status="todo"
    )
    second = entry(
        "task",
        "汇总差异",
        projectId=pid,
        minutes88=120,
        status="todo",
        plan={"needs": [{"id": first["id"], "gate": "done"}]},
    )
    other = entry(
        "task",
        "归档变更",
        projectId=pid,
        status="todo",
        plan={"needs": [{"id": second["id"], "gate": "done"}]},
    )
    meeting = entry(
        "meeting", "周一例会", projectId=pid, date=mon, time="09:00", endTime="10:00"
    )
    commit88(p, [project, first, second, other, meeting])

    def lookup(item):
        return next(x for x in rows(p) if x["id"] == item["id"])

    def plan():
        pickProject(p, project["title"])
        nav(p, "日程与任务")
        click(p, "切换工作视图")
        click(p, "计划")
        click(p, "工期预测")

    plan()
    expect(p.locator(".eta89")).to_contain_text("1 项待确认")
    p.get_by_role("combobox", name="每天可用时间", exact=True).click()
    p.get_by_role("option", name="每天 4 小时", exact=True).click()
    p.get_by_label("项目目标日", exact=True).fill(thu)
    p.get_by_label("添加休息日", exact=True).fill(tue)
    expect(p.locator(".off89")).to_contain_text(tue)
    assert not lookup(project).get("forecast89")
    click(p, "保存设置")
    expect(
        p.locator(".forecast89").get_by_role("button", name="保存设置")
    ).to_have_count(0)
    assert lookup(project)["forecast89"] == {
        "daily": 240,
        "daysOff": [tue],
        "deadline": thu,
    }
    p.get_by_label("预计分钟 归档变更", exact=True).fill("60")
    click(p, "保存估时 归档变更")
    expect(p.locator(".eta89")).to_contain_text("提前 1 天")
    assert lookup(other)["minutes88"] == 60
    p.get_by_label("预计分钟 核对原始表", exact=True).fill("660")
    click(p, "保存估时 核对原始表")
    expect(p.locator(".eta89")).to_contain_text(fri)
    expect(p.locator(".eta89")).to_contain_text("晚 1 天")
    assert (
        lookup(first)["date"] == mon
        and not lookup(second).get("date")
        and len(rows(p)) == 5
    )
    print(
        "PASS project capacity, days off, deadline, dependency, multi-day work, no calendar writes"
    )
    plan()
    expect(p.locator(".eta89")).to_contain_text(fri)
    expect(p.get_by_role("combobox", name="每日安排上限")).to_contain_text(
        "每天最多 4 小时"
    )
    assert lookup(first)["minutes88"] == 660
    p.mouse.move(20, 370)
    stamp(p, "forecast")
    click(p, "调整截止日")
    p.get_by_label("新截止日", exact=True).fill(fri)
    p.get_by_label("调整 核对原始表", exact=True).check()
    p.get_by_label("调整 汇总差异", exact=True).check()
    assert not lookup(first).get("dueOn")
    stamp(p, "due-preview")
    click(p, "应用 · 2")
    expect(p.locator(".deadlines110")).to_have_count(0)
    assert lookup(first)["date"] == mon and lookup(second)["dueOn"] == fri
    assert not lookup(other).get("dueOn")
    p.set_viewport_size({"width": 560, "height": 710})
    click(p, "调整截止日")
    p.get_by_label("新截止日", exact=True).fill(thu)
    p.get_by_label("调整 核对原始表", exact=True).check()
    stamp(p, "due-narrow")
    click(p, "应用 · 1")
    expect(p.locator(".deadlines110")).to_have_count(0)
    assert lookup(first)["originalDue88"] == fri and lookup(first)["dueOn"] == thu
    assert lookup(second)["dueOn"] == fri
    print("PASS atomic deadlines and preserved commitments")
    p.set_viewport_size({"width": 1320, "height": 860})

    print("PASS forecast after reload")
    click(p, "切换工作视图")
    click(p, "日历")

    def switch(s):
        click(p, "切换时间跨度")
        p.locator(".popover").get_by_role("button", name=s, exact=True).click()

    switch("年")
    today = str(date.today())
    assert p.locator(".miniDay89").count() in [365, 366]
    p.locator('.miniDay89[aria-current="date"]').click()
    expect(p.locator(".span89")).to_contain_text("日")
    switch("月")
    expect(p.locator(".monthGrid")).to_be_visible()
    switch("周")
    expect(p.locator(".span89")).to_contain_text("周")
    print("PASS calendar drill-down and span switches")


if __name__ == "__main__":
    run88(run)
