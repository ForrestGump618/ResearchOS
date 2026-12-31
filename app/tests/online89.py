"""Optional online QA. Uses synthetic data, isolated profile and a session-only DeepSeek connection."""

import io, re, sys, json, time, os, contextlib
from pathlib import Path
from datetime import date, timedelta
from desktop88 import (
    session,
    sync_playwright,
    prep,
    invoke,
    pickProject,
    entry,
    commit88,
    rows,
    nav,
    temp,
)
from playwright.sync_api import expect

log_path = temp / "result.json"
result = {"checks": []}


def report(label, **info):
    result["checks"].append({"check": label, **info})
    log_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf8"
    )
    print(label, info, file=sys.__stdout__, flush=True)


def btn(p, s):
    return p.get_by_role("button", name=s, exact=True).first


endpoint = "https://api.deepseek.com/chat/completions"


def bind(p):
    global phase
    phase = "Open provider page"
    btn(p, "设置").click()
    btn(p, "智能体").click()
    btn(p, "模型与供应商").click()
    p.get_by_placeholder("连接名称").fill("仅本次联调")
    field = p.get_by_label("完整对话接口", exact=True)
    field.fill(endpoint)
    assert field.input_value() == endpoint
    phase = "session API key"
    token = Path(sys.argv[1]).read_text(encoding="utf-8-sig").strip()
    assert re.fullmatch("[a-zA-Z0-9._-]{16,180}", token)
    p.get_by_label("API Key", exact=True).fill(token)
    phase = "Load model list"
    btn(p, "获取模型列表").click()
    status = p.locator(".configFoot71 [role=status]")

    def statuscheck():
        expect(btn(p, "获取模型列表")).to_be_enabled(timeout=60000)
        text = status.inner_text().strip()
        if text and text != "连接正常" and text != "仅在本次打开期间使用":
            report("provider status", detail=text.replace(token, "-")[:100])

    statuscheck()
    picker = p.get_by_role("combobox", name="可用模型", exact=True)
    picker.click(timeout=4000)
    choices = p.get_by_role("option").all_inner_texts()
    model = next(
        x
        for x in [
            "deepseek-v4-flash",
            "deepseek-flash",
            "deepseek-chat",
            "deepseek-v4-pro",
        ]
        if x in choices
    )
    p.get_by_role("option", name=model, exact=True).first.click()
    assert p.get_by_label("模型 ID", exact=True).input_value() == model
    report(
        "PASS provider list",
        selected=model,
        returned=len([x for x in choices if x.startswith("deepseek")]),
    )
    phase = "Probe"
    btn(p, "测试连接").click()
    statuscheck()
    expect(status).to_have_text("连接正常")
    phase = "Temporary model"
    btn(p, "仅本次").click()
    expect(status).to_have_text("仅在本次打开期间使用")
    assert token not in p.evaluate(
        "JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"
    )
    report("PASS probe and session-only profile")
    p.keyboard.press("Escape")
    p.wait_for_timeout(370)
    btn(p, "智能工作台").click()
    p.locator(".desk").wait_for()
    effort = p.get_by_role("combobox", name="本次推理等级", exact=True)
    if effort.count():
        effort.click()
        off = p.get_by_role("option", name="关闭", exact=True)
        if off.count():
            off.first.click()
        else:
            p.keyboard.press("Escape")
    p.evaluate(
        """()=>{window.qaSteps=[]; addEventListener('ros-step',e=>window.qaSteps.push({names:e.detail.tools, failed:e.detail.failed,issue:e.detail.issue}))}"""
    )


def ask(p, stage, question):
    global phase
    phase = stage
    p.evaluate("window.qaSteps=[]")
    before = p.locator(".turn").count()
    start = time.monotonic()
    p.get_by_label("任务描述", exact=True).fill(question)
    btn(p, "发送").click()
    for _ in range(350):
        p.wait_for_timeout(330)
        if p.locator(".review8:visible").count():
            apply = btn(p, "全部接受")
            if apply.count() and apply.is_visible():
                apply.click()
                p.wait_for_timeout(580)
            else:
                raise RuntimeError("review")
        if (
            p.locator(".desk .notice[role=alert]:visible").count()
            and not p.locator(".working7,.running11").count()
        ):
            break
        if (
            p.locator(".turn").count() > before
            and not p.locator(".working7,.running11").count()
        ):
            break
    p.wait_for_timeout(600)
    steps = p.evaluate("window.qaSteps")
    tools = [tool for s in steps if not s["failed"] for tool in s["names"]]
    failure = [tool for s in steps if s["failed"] for tool in s["names"]]
    ans = p.locator(".turn").last.locator(".answer7").last
    reply = ans.inner_text().strip() if ans.count() else ""
    report(
        stage,
        seconds=round(time.monotonic() - start, 2),
        tools=tools,
        errors=failure,
        categories=[s.get("issue") for s in steps if s["failed"]],
        characters=len(reply),
        count=len(rows(p)),
    )
    assert (
        reply
        and not p.locator(".working7,.running11").count()
        and p.locator(".turn").count() > before
    )
    return reply, tools


def simulate(p, extended):
    global phase
    prep(p)
    phase = "synthetic project"
    assert not rows(p)
    project = entry("project", "晨光模拟复核")
    pid = project["id"]
    first = entry("task", "合并随访表", projectId=pid, minutes88=180, status="todo")
    second = entry(
        "task",
        "交叉复核",
        projectId=pid,
        minutes88=120,
        status="todo",
        plan={"needs": [{"id": first["id"], "gate": "done"}]},
    )
    note = entry("note", "交接记录", projectId=pid, body="仅在小组内汇报。")
    commit88(p, [project, first, second, note])
    pickProject(p, project["title"])
    bind(p)
    d = str(date.today() + timedelta(days=6))
    later = str(date.today() + timedelta(days=7))
    _, tools = ask(
        p,
        "create",
        "请在当前项目创建一个名叫「整理复核清单」的待办，安排在"
        + d
        + " 10:00 到 10:45。只创建这一个任务。",
    )

    def find(title):
        matches = [x for x in rows(p) if x["title"] == title and not x.get("deleted")]
        assert len(matches) == 1
        return matches[0]

    made = find("整理复核清单")
    assert (
        made["kind"] == "task"
        and made["projectId"] == pid
        and made["date"] == d
        and made["time"] == "10:00"
    )
    assert len(rows(p)) == 5
    report("PASS create", end=made.get("endTime"))
    _, tools = ask(
        p,
        "move",
        "把刚才那一项改到"
        + later
        + " 14:00 到 14:45，同时在现有笔记「交接记录」末尾单独追加「本次按随访日期核对。」。",
    )
    moved = find(made["title"])
    assert (
        moved["id"] == made["id"]
        and moved["date"] == later
        and moved["time"] == "14:00"
        and len(rows(p)) == 5
    )
    saved = find("交接记录")
    assert (
        "小组内汇报" in saved["body"] and saved["body"].count("本次按随访日期核对") == 1
    )
    report("PASS changed schedule and appended once", end=moved.get("endTime"))
    btn(p, "新建会话").click()
    p.wait_for_timeout(500)
    res, tools = ask(
        p,
        "recall",
        "请只查当前项目，整理复核清单现在安排在哪一天几点？交接记录里规定了按什么核对？日期用 YYYY-MM-DD。",
    )
    assert later in res and "14" in res and "随访日期" in res and len(rows(p)) == 5
    report("PASS new session and saved state")
    if extended:
        forecast_scenario(p, pid)
    if "--review" in sys.argv:
        check = sorted((x["id"], x["rev"]) for x in rows(p))
        btn(p, "新建会话").click()
        p.wait_for_timeout(500)
        reply, _ = ask(
            p,
            "review",
            "请为当前项目做周复盘并规划下周。列出待办、依赖关系和已安排的日期。请先核对工作区，输出计划草案，不写入。给出具体日期 YYYY-MM-DD。",
        )
        assert "交叉复核" in reply and "合并随访表" in reply and later in reply
        assert check == sorted((x["id"], x["rev"]) for x in rows(p))
        report("PASS review without changes")
    p.screenshot(path=temp / "milo.png", scale="css")


def forecast_scenario(p, pid):
    before = sorted((x["id"], x["rev"]) for x in rows(p))
    reply, tools = ask(
        p,
        "delivery",
        "用项目工期预测，按每工作日4小时，这个项目预计哪天完成？请给出总分钟数、前后依赖和 YYYY-MM-DD 日期。只试算，不改动。",
    )
    assert "project_forecast" in tools and "345" in reply
    assert before == sorted((x["id"], x["rev"]) for x in rows(p))
    _, tools = ask(
        p,
        "effort",
        "合并随访表的预计用时改为 9 小时，保留依赖与日程。保存后用项目工期预测再按每天 4 小时算一次。",
    )
    assert "task_estimate" in tools and "project_forecast" in tools
    assert tools.count("task_estimate") == 1
    items = rows(p)
    one = next(x for x in items if x["title"] == "合并随访表")
    two = next(x for x in items if x["title"] == "交叉复核")
    assert (
        one["minutes88"] == 540
        and not one.get("date")
        and two["plan"]["needs"][0]["id"] == one["id"]
    )
    assert one["rev"] == dict(before)[one["id"]] + 1 and len(items) == 5
    btn(p, "新建会话").click()
    p.wait_for_timeout(500)
    reply, tools = ask(
        p,
        "recomputed",
        "请重新调用项目工期预测，按每天4小时，告诉我全部未完成任务合计多少分钟，受前置任务影响的是哪一项？请用表格列出每一项预计完成时间。勿写入。",
    )
    assert "project_forecast" in tools and "705" in reply and "交叉复核" in reply
    end = next(x for x in items if x["title"] == "整理复核清单")
    table = (
        p.locator(".turn")
        .last.locator(".answer7 table tr")
        .filter(has_text="整理复核清单")
    )
    assert (
        table.count() == 1
        and end["date"] in table.inner_text()
        and end["endTime"] in table.inner_text()
    )
    report("PASS individual fixed date matches the saved task")
    assert sorted((x["id"], x["rev"]) for x in rows(p)) == sorted(
        (x["id"], x["rev"]) for x in items
    )
    report("PASS effort, dependency, read-only forecast and cross-session update")


def test_proposal(p):
    global phase
    prep(p)
    pr = entry("project", "白露 · 资料核对")
    items = [
        entry(
            "task",
            name,
            projectId=pr["id"],
            minutes88=45,
            status="todo",
            dueOn=str(date.today() + timedelta(days=i + 5)),
        )
        for i, name in enumerate(["汇总待复核条目", "校对随访表字段", "整理讨论提纲"])
    ]
    commit88(p, [pr, *items])
    pickProject(p, pr["title"])
    bind(p)
    phase = "Milo plan preview"
    btn(p, "近况与记忆").click()
    tab = p.locator(".miloPlan88")
    if tab.get_attribute("open") is None:
        tab.locator("summary").first.click()
    btn(p, "两周").click()
    btn(p, "生成计划").click()
    expect(btn(p, "生成计划")).to_be_enabled(timeout=100000)
    proposed = p.locator(".plan91 article.miloStep")
    expect(proposed.first).to_be_visible(timeout=8000)
    before = {t["id"]: t for t in rows(p)}
    assert len(before) == 4 and not any(before[t["id"]].get("date") for t in items)
    report("PASS real plan preview", proposals=proposed.count())
    phase = "Milo accept one suggestion"
    card = (
        proposed.filter(
            has=p.locator(".source91").filter(has_text=re.compile("条目|字段|提纲"))
        )
        .filter(has=btn(p, "排入日历"))
        .first
    )
    expect(card).to_be_visible()
    source = card.locator(".source91").inner_text()
    parent = next(t for t in items if t["title"] == source)
    card.get_by_role("button", name="排入日历", exact=True).click()
    expect(p.locator(".plan91")).to_contain_text("刚刚已安排")
    after = rows(p)
    new = [t for t in after if t["id"] not in before]
    assert (
        len(new) == 1
        and new[0]["kind"] == "event"
        and new[0].get("parentId") == parent["id"]
    )
    assert new[0]["date"] and new[0]["time"] and new[0]["projectId"] == pr["id"]
    assert len([t for t in after if t["kind"] == "task"]) == 3
    assert all(before[t["id"]]["rev"] == t["rev"] for t in after if t["id"] in before)
    report(
        "PASS single calendar child, original tasks and deadlines unchanged",
        events=len(new),
        records=len(after),
    )
    p.screenshot(path=temp / "plan.png", scale="css")


if __name__ == "__main__":
    print("QA", temp.name, file=sys.__stdout__, flush=True)
    phase = "Start"
    with (
        contextlib.redirect_stdout(io.StringIO()),
        contextlib.redirect_stderr(io.StringIO()),
    ):
        with sync_playwright() as pw:
            with session(pw) as page:
                try:
                    if "--plan-only" in sys.argv:
                        test_proposal(page)
                    else:
                        simulate(page, "--forecast" in sys.argv)
                except Exception as e:
                    report("FAILED", phase=phase, exception=type(e).__name__)
                    sys.exit(1)
            with session(pw) as page:
                latest = rows(page)
                if "--plan-only" in sys.argv:
                    assert (
                        len(latest) == 5
                        and len(
                            [
                                r
                                for r in latest
                                if r["kind"] == "event"
                                and r.get("parentId")
                                and r.get("date")
                                and r.get("time")
                            ]
                        )
                        == 1
                    )
                    assert "api.deepseek.com" not in page.evaluate(
                        "localStorage['agent.profiles3']||''"
                    )
                    report("PASS plan restart without saved profile")
                    sys.exit(0)
                assert len([v for v in latest if v["title"] == "整理复核清单"]) == 1
                assert (
                    next(v["body"] for v in latest if v["title"] == "交接记录").count(
                        "按随访日期核对"
                    )
                    == 1
                )
                assert "api.deepseek.com" not in page.evaluate(
                    "localStorage['agent.profiles3']||''"
                )
                report("PASS restart and no saved profile")
