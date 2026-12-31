"""Isolated Windows smoke tests. Run python tests/desktop88.py <case> from app.

Each invocation starts the locally compiled Tauri build with a temporary profile.
Available cases: flow, docs, pdf, accept, drag, ocrtest, navigation, details. No credentials needed.
"""

import json
import os
import shutil
import statistics
import sys
import uuid
from playwright.sync_api import sync_playwright, expect
from native import temp, session, invoke, click, app

os.environ["NO_PROXY"] = "127.0.0.1,localhost"
qa = temp
exe = app


def uid():
    return str(uuid.uuid4())


def rows(p):
    return invoke(p, "workspace")["items"]


def commit88(p, items):
    return invoke(
        p,
        "commit",
        workspaceId=invoke(p, "workspace")["workspaceId"],
        key=uid(),
        items=items,
    )


def entry(kind, title, **opts):
    return (
        dict(
            kind=kind,
            title=title,
            id=uid(),
            body="",
            rev=0,
            createdAt="2026-12-31T00:00:00Z",
        )
        | opts
    )


def grant(p, folder):
    token = uid()
    ws = invoke(p, "workspace")["workspaceId"]
    (temp / "isolated" / "Profile" / ("link-" + token + ".json")).write_text(
        json.dumps(
            dict(workspace=ws, roots=["\\\\?\\" + str(folder.resolve())], cache={})
        ),
        encoding="utf8",
    )
    return token


def nav(p, name):
    p.locator(".side10").get_by_role("button", name=name, exact=True).first.click()


def pickProject(p, name):
    p.reload()
    p.locator(".side10").wait_for()
    click(p, "切换项目")
    p.locator(".projectName15").filter(has_text=name).first.click()


def stamp(p, label):
    p.wait_for_timeout(190)
    p.screenshot(path=qa / (label + ".png"), scale="css")


def prep(p):
    p.set_default_timeout(7000)
    p.set_viewport_size({"width": 1320, "height": 860})


def run88(fn):
    print(exe, temp, flush=True)
    with sync_playwright() as pw:
        with session(pw) as p:
            prep(p)
            fn(p)


def flow88(p):
    project = entry("project", "星河随访")
    pid = project["id"]

    def obj(k, n, **opts):
        return entry(k, n, projectId=pid, **opts)

    commit88(
        p,
        [
            project,
            obj("method", "核对清单", body="按时间排序、核对版本", number10="MT001"),
            obj("task", "核对缺失值", minutes88=35, status="todo"),
            obj("task", "等待反馈", minutes88=20, status="waiting"),
            obj("reference", "协作组随访", tags=["随访", "协作"]),
            obj("reference", "本地筛选", tags=["随访"]),
            obj("paper", "月度报告", writingType="报告", writingStage="起草"),
        ],
    )

    def b(s):
        return p.get_by_role("button", name=s, exact=True).first

    def click(s):
        b(s).click()

    def saved(title):
        for _ in range(50):
            for x in rows(p):
                if x["title"] == title:
                    return x
            p.wait_for_timeout(120)
        raise Exception("not saved " + title)

    pickProject(p, project["title"])
    stamp(p, "home")
    nav(p, "收集箱")
    box = p.get_by_label("快速记录", exact=True)
    box.fill("连续录入")
    box.press("Shift+Enter")
    p.keyboard.insert_text("第二行")
    box.press("Enter")
    expect(box).to_have_value("")
    expect(box).to_be_focused()
    assert "第二行" in saved("连续录入")["body"]
    box.fill("核对周报 /rw")
    box.press("Tab")
    box.press("Enter")
    expect(box).to_have_value("")
    assert saved("核对周报")["kind"] == "task"
    print("PASS inbox")
    nav(p, "实验")
    click("新建实验")
    stamp(p, "new")
    click("返回列表")
    p.wait_for_timeout(950)
    assert not [x for x in rows(p) if x["kind"] == "experiment"]
    click("编号设置")
    p.locator("input[name=experiment]").fill("EP")
    p.locator("input[name=byParent]").check()
    p.locator(".codeForm88 button[type=submit]").click()
    expect(p.locator(".codeForm88")).to_have_count(0)
    click("新建实验")
    typing = p.locator(".book88 .ProseMirror").first
    typing.click()
    p.keyboard.insert_text("随访结果复核")
    x = saved("随访结果复核")
    assert x["number10"] == "EP001" and x.get("date") and x.get("projectId") == pid, x
    click("引用方法")
    p.locator(".lookup88 button").first.click()
    p.get_by_label("结果与讨论", exact=True).fill("已核对分组")
    p.wait_for_timeout(1300)
    x = saved("随访结果复核")
    assert (
        x["methodRefs88"][0]["rev"] == 1
        and x.get("results10") == "已核对分组"
        and "核对清单" in x["body"]
    ), x
    click("在侧栏查看大纲")
    expect(p.locator(".sideNav88 nav")).to_be_visible()
    p.locator(".sideNav88").get_by_role("button", name="结果与讨论", exact=True).click()
    expect(p.locator(".sideNav88 button[aria-current=location]")).to_have_text(
        "结果与讨论"
    )
    click("返回文件夹")
    print("PASS outline")
    stamp(p, "book")
    click("批次与任务")
    click("新建批次")
    p.get_by_label("记录名称", exact=True).fill("第一批")
    batch = saved("第一批")
    assert batch["number10"] == "EP001-01" and batch["experimentId"] == x["id"]
    print(
        "PASS blank, codes, record, batch and methods", x["number10"], batch["number10"]
    )
    nav(p, "会议与汇报")
    click("新建会议与汇报")
    p.get_by_label("记录名称", exact=True).fill("月度讨论")
    click("使用模板")
    click("会议纪要")
    p.wait_for_timeout(1200)
    assert "议题" in saved("月度讨论")["body"]
    stamp(p, "meeting")
    print("PASS meeting")
    nav(p, "文献")
    click("按标签筛选")
    p.locator(".tagOptions88").get_by_text("协作", exact=True).click()
    p.get_by_placeholder("视图名称").fill("协作记录")
    p.locator(".tagEditor88 button[type=submit]").click()
    p.keyboard.press("Escape")
    expect(p.get_by_text("协作组随访", exact=True).first).to_be_visible()
    assert not p.get_by_text("本地筛选", exact=True).count()
    stamp(p, "papers")
    nav(p, "写作")
    expect(p.get_by_text("月度报告", exact=True).first).to_be_visible()
    nav(p, "文献")
    click("协作记录")
    assert not p.get_by_text("本地筛选", exact=True).count()
    print("PASS saved filter")
    nav(p, "日程与任务")
    click("切换工作视图")
    click("计划")
    before = saved("核对缺失值")
    click("预览排期")
    assert before == saved("核对缺失值")
    stamp(p, "plan")
    p.locator(".plan88 section").get_by_text("应用排期", exact=False).click()
    p.wait_for_timeout(1150)
    current = saved("核对缺失值")
    assert (
        current["id"] == before["id"]
        and current.get("time")
        and not saved("等待反馈").get("time")
    ), current
    print("PASS plan", current.get("date"), current.get("time"))
    click("切换工作视图")
    click("日历")
    stamp(p, "calendar")
    click("智能工作台")
    click("近况与记忆")
    expect(p.locator(".embedded88")).to_be_visible()
    stamp(p, "milo")
    p.locator(".back88").click()
    expect(p.locator(".embedded88")).to_have_count(0)
    stamp(p, "chat")
    click("智能工作台")
    p.set_viewport_size({"width": 812, "height": 685})
    stamp(p, "small")
    click("专注模式")
    stamp(p, "focus")
    click("退出专注")
    print("PASS Milo and focus")
    p.set_viewport_size({"width": 1320, "height": 860})
    pickProject(p, project["title"])
    nav(p, "实验")
    p.get_by_text("随访结果复核", exact=True).first.click()
    expect(p.locator(".book88 .ProseMirror")).to_contain_text("核对清单")
    expect(p.get_by_label("结果与讨论", exact=True)).to_have_value("已核对分组")
    assert (
        saved("第一批").get("experimentId") == x["id"]
        and not p.get_by_text("重试保存", exact=True).count()
    )
    print("PASS reopen")


def docs88(p):
    project = entry("project", "复核与整理")
    pid = project["id"]
    other = entry("project", "既有文献库")
    original = entry(
        "reference",
        "跨项目重复项",
        projectId=other["id"],
        doi="10.1234/one",
        tags=["回顾", "协作"],
    )
    note = "\n\n".join(
        str(i)
        + "  随访记录仅用于桌面测试。内容根据项目讨论整理，请检查每一条记录的更新时间和归属。"
        * 2
        for i in range(250)
    )
    manuscript = entry(
        "paper",
        "项目阶段报告",
        body=note,
        projectId=pid,
        writingType="报告",
        writingStage="起草",
    )
    article = entry(
        "paper", "投稿初稿", projectId=pid, writingType="论文", writingStage="返修"
    )
    commit88(p, [project, other, original, manuscript, article])

    def click(s):
        p.get_by_role("button", name=s, exact=True).first.click()

    def choose(s, v):
        p.get_by_role("combobox", name=s, exact=True).click()
        p.get_by_role("option", name=v, exact=True).click()

    pickProject(p, project["title"])
    nav(p, "写作")
    choose("按稿件类型筛选", "报告")
    assert p.locator(".entry8").count() == 1
    choose("按写作阶段筛选", "返修")
    assert not p.locator(".entry8").count()
    choose("按写作阶段筛选", "起草")
    print("PASS manuscript filters")
    times = []
    for i in range(5):
        if i:
            nav(p, "写作")
            p.wait_for_timeout(180)
        box = p.locator(".entry8").filter(has_text="项目阶段报告").first
        box.wait_for()
        times.append(
            box.locator("button.line8").evaluate("""async el=>{
     let start=performance.now();el.click()
     while(!document.querySelector('.docScroll8 .ProseMirror')?.textContent.includes("249")){
       if(performance.now()-start>8000){
        if(document.querySelector('.docScroll8 .ProseMirror')?.textContent.includes("249"))break
        throw Error("missing final paragraph")
       }
       await new Promise(r=>requestAnimationFrame(r))
     }
     const loaded=performance.now()
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     return [Math.round((loaded-start)*10)/10,Math.round((performance.now()-start)*10)/10]
  }""")
        )
        if i == 0:
            p.locator(".docScroll8").evaluate("el=>el.scrollTop=730")
            p.wait_for_timeout(170)
        if i == 1:
            assert abs(p.locator(".docScroll8").evaluate("el=>el.scrollTop") - 730) < 5
    print(
        "document",
        len(note.encode()),
        times,
        "warm",
        statistics.median(x[-1] for x in times[1:]),
    )
    click("智能工作台")
    click("审阅稿件")
    expect(p.locator("textarea[aria-label=任务描述]")).to_have_value(
        "检查当前稿件里需要补充的引用和前后不一致的表述，标出具体段落。"
    )
    stamp(p, "milo-context")
    click("智能工作台")
    print("PASS context draft")
    nav(p, "文献")
    click("添加文献")
    p.get_by_label("文献题录", exact=True).fill("https://doi.org/10.1234/one")
    click("预览")
    expect(p.locator(".citationList88")).to_contain_text("关联已有文献")
    click("收录所选")
    expect(p.locator(".import88")).not_to_be_visible()
    record = [t for t in rows(p) if t["kind"] == "reference"]
    assert (
        len(record) == 1
        and pid in record[0]["shared10"]
        and record[0]["projectId"] == other["id"]
        and record[0]["tags"] == original["tags"]
    )
    expect(p.locator(".content8")).to_contain_text("跨项目重复项")
    print("PASS cross-project deduplication")
    nav(p, "日程与任务")
    click("切换工作视图")
    click("计划")
    for unit in ["日", "周", "月", "季", "年"]:
        choose("计划周期", unit)
        p.get_by_label("复核与整理目标", exact=True).fill(unit + "目标示例")
        p.locator(".goal88 button[type=submit]").click()
        p.wait_for_timeout(440)
        expect(p.get_by_label("复核与整理目标", exact=True)).to_have_value(
            unit + "目标示例"
        )
    obj = next(t for t in rows(p) if t["id"] == pid)
    assert len(obj["goals88"]) == 5, obj.get("goals88")
    print("PASS 5 periods and saved goals")
    click("专注模式")
    click("退出专注")
    nav(p, "总览")
    click("项目近况")
    expect(p.locator(".embedded88")).to_be_visible()
    p.locator(".back88").click()
    click("历史")
    click("查看项目足迹")
    expect(p.locator(".embedded88 .weaveTabs [aria-current=page]")).to_contain_text(
        "足迹"
    )
    print("PASS overview and history")


def makepdf():
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 440 580] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    stream = "BT /F1 20 Tf 32 515 Td (Follow-up notebook) Tj ET\nBT /F1 12 Tf 32 485 Td (Synthetic example. DOI 10.1234/abc8) Tj ET\n"
    objs += [
        "<< /Length " + str(len(stream)) + " >>\nstream\n" + stream + "endstream",
        "<< /Title (Research notebook) /Author (Demo Author) >>",
    ]
    data = "%PDF-1.4\n"
    offsets = []
    for i, x in enumerate(objs):
        offsets.append(len(data))
        data += str(i + 1) + " 0 obj\n" + x + "\nendobj\n"
    xref = len(data)
    data += (
        "xref\n0 7\n0000000000 65535 f \n"
        + "".join("%010d 00000 n \n" % o for o in offsets)
        + "trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n"
        + str(xref)
        + "\n%%EOF\n"
    )
    return data.encode("ascii")


def pdf88(p):
    project = entry("project", "文献批量验证", restricted=True)
    other = entry("project", "文献旧项目")
    pid = project["id"]
    commit88(
        p,
        [
            project,
            other,
            entry("reference", "原有文献", doi="10.1111/previous", projectId=pid),
        ],
    )

    def click(s):
        p.get_by_role("button", name=s, exact=True).first.click()

    pickProject(p, project["title"])
    nav(p, "文献")
    click("添加文献")
    pop = p.locator(".import88")
    pop.get_by_label("文献题录").fill(
        "https://doi.org/10.1111/previous\nhttps://doi.org/10.1111/previous"
    )
    click("预览")
    expect(pop).to_contain_text("已收录")
    expect(pop.get_by_role("button", name="收录所选")).to_be_disabled()
    pop.get_by_label("文献题录").fill("")
    pop.get_by_label("导入题录文件").set_input_files(
        [
            {
                "name": "one.ris",
                "mimeType": "text/plain",
                "buffer": b"TY  - JOUR\nTI  - Annual review\nDO  - 10.1234/example\nAU  - A Lee\nPY  - 2026\nER  -\n",
            },
            {
                "name": "list.bib",
                "mimeType": "text/plain",
                "buffer": b"@article{item, title={Follow-up group}, year=2025,doi={10.1111/example2}}",
            },
            {"name": "example.pdf", "mimeType": "application/pdf", "buffer": makepdf()},
        ]
    )
    click("预览")
    expect(pop).to_contain_text("3 篇", timeout=12000)
    stamp(p, "import")
    click("收录所选")
    expect(pop).not_to_be_visible()
    refs = [t for t in rows(p) if t["kind"] == "reference"]
    assert len(refs) == 4 and any(
        t.get("files") and t.get("doi") == "10.1234/abc8" for t in refs
    ), refs
    print("PASS PDF RIS BibTeX duplicates", [(t["title"], t.get("doi")) for t in refs])
    p.locator(".content8").get_by_text("Research notebook", exact=True).first.click()
    expect(p.locator(".embedded8 canvas:visible").first).to_be_visible(timeout=15000)

    def read(mode):
        p.get_by_role("combobox", name="阅读模式", exact=True).click()
        p.get_by_role("option", name=mode, exact=True).click()

    read("并排")
    expect(p.locator(".readerSplit88 .ProseMirror").first).to_be_visible()
    expect(p.locator(".readerSplit88 canvas:visible").first).to_be_visible()
    stamp(p, "reader")
    read("笔记")
    typing = p.locator(".docScroll8 .ProseMirror").first
    typing.click()
    p.keyboard.insert_text("复核标注，带入讨论。")
    p.wait_for_timeout(1350)
    assert any("带入讨论" in x["body"] for x in rows(p))
    read("原文")
    print("PASS split and notes")
    for layout in ["紧凑", "舒适", "标准"]:
        p.locator(".docCommands8").get_by_role("button", name="更多操作").click()
        if layout == "舒适":
            stamp(p, "reader-options")
        click("排版 · " + layout)
        expect(p.locator(".doc8")).to_have_attribute("data-density", layout)
    print("PASS reading density")
    for _ in range(4):
        read("笔记")
        read("原文")
    expect(p.locator(".embedded8 canvas:visible").first).to_be_visible(timeout=15000)
    print("PASS rapid reader changes")
    click("固定 Research notebook")
    nav(p, "文献")
    p.locator(".content8").get_by_text("Annual review", exact=True).first.click()
    expect(p.locator(".documentTabs88 .tabText88")).to_have_count(2)
    click("关闭 Annual review")
    expect(p.locator(".documentTabs88 .tabText88")).to_have_count(1)
    click("恢复标签页")
    expect(p.locator(".documentTabs88 .tabText88")).to_have_count(2)
    stamp(p, "tabs")
    pickProject(p, project["title"])
    expect(p.locator(".documentTabs88 .tabText88")).to_have_count(2)
    assert (
        p.locator(".documentTabs88 button.pin88").first.get_attribute("aria-pressed")
        == "true"
    )
    print("PASS tabs pin close restore and reload")


def accept88(p):
    folder = temp / "文件 01"
    for name, s in {
        "a.md": "# 文件复核\n\n模拟的工作记录。" * 1800,
        "raw/测量2.csv": "x,y\n1,3\n",
        "raw/测量10.csv": "x,y\n1,5\n",
        "abc/记录.txt": "样本表A",
        "b.md": "项目说明",
    }.items():
        f = folder / name
        f.parent.mkdir(exist_ok=True, parents=True)
        f.write_bytes(s.encode())
    (folder / "00正文.txt").write_bytes("测试数据".encode("gbk"))
    for i in range(140):
        (folder / ("材料" + str(i) + ".txt")).write_bytes(
            ("第" + str(i) + "条").encode()
        )
    ws = invoke(p, "workspace")["workspaceId"]
    t = grant(p, folder)
    project = entry(
        "project",
        "编号复核",
        restricted=True,
        studio=dict(id=t, root=folder.name, files=5),
    )
    folder2 = temp / "关联文件夹"
    shutil.copytree(folder, folder2)
    u = grant(p, folder2)
    pid = project["id"]
    commit88(p, [project])
    p.evaluate(
        "([ws,pid,token])=>localStorage['ros.link10.'+ws]=JSON.stringify([{pid,id:token,root:'关联文件夹'}])",
        [ws, pid, u],
    )
    pickProject(p, project["title"])
    nav(p, "数据")

    stamp(p, "data-before")

    def button(name):
        return p.get_by_role("button", name=name, exact=True).first

    button("更多数据操作").click()
    expect(button("链接文件夹")).to_be_visible()
    expect(button("链接文件")).to_be_visible()
    p.keyboard.press("Escape")
    btn = button("管理目录 关联文件夹")
    btn.click()
    p.locator(".popover").get_by_role("button", name="完整验算").click()
    expect(p.locator(".fileWatch100")).to_contain_text("完整验算", timeout=40000)
    print("watch", p.locator(".fileWatch100").inner_text())
    assert len(rows(p)) == 147
    expect(p.locator(".fileName10").filter(has_text="a.md").first).to_be_visible()

    def measure():
        result = []
        for i in range(6):
            link = p.locator(".fileName10").filter(has_text="a.md").first
            link.scroll_into_view_if_needed()
            timing = link.evaluate("""async el=>{
     const t0=performance.now()
     el.click()
     const t1=performance.now()
     const get=()=>document.querySelector('.localText88')
     await new Promise((ok,fail)=>{
       const f=()=>{if(get()?.textContent.includes("模拟的工作"))return ok();if(performance.now()-t0>9000)return fail(new Error(get()?.textContent.slice(0,60)||'no text'));requestAnimationFrame(f)};f()
     })
     const t2=performance.now()
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     return [t1-t0,t2-t0,performance.now()-t0].map(t=>Math.round(t*10)/10)
   }""")
            result.append(timing)
            link.click()
            expect(p.locator(".localText88")).to_have_count(0)
        return result

    timings = measure()
    print("visible", timings, "median", statistics.median(x[2] for x in timings[1:]))
    stamp(p, "data-after")
    p.locator(".fileName10").filter(has_text="00正文.txt").first.click()
    expect(p.locator(".localText88")).to_contain_text("测试数据")
    p.locator(".fileName10").filter(has_text="00正文.txt").first.click()
    f = folder2 / "raw/测量2.csv"
    st = f.stat()
    f.write_bytes(b"x,y\n9,9\n")
    os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns))
    btn.click()
    p.locator(".popover").get_by_role("button", name="完整验算").click()
    for _ in range(80):
        if any(t["title"] == "测量2.csv" and t["rev"] > 1 for t in rows(p)):
            break
        p.wait_for_timeout(250)
    else:
        raise Exception("missed equal-size edit")
    button("管理项目目录").click()
    expect(p.locator(".popover").get_by_role("button", name="整理目录")).to_be_visible()
    p.locator(".popover").get_by_role("button", name="完整验算").click()
    expect(p.locator(".fileStatus")).to_contain_text("完整验算完成", timeout=50000)
    p.wait_for_timeout(1100)
    print("project", p.locator(".fileStatus").inner_text(), len(rows(p)))
    print(
        "changes",
        [
            (x["title"], x.get("missing10"), x.get("rev"), x.get("kind"))
            for x in rows(p)
            if x["title"] == "测量2.csv"
        ],
    )
    assert (
        len([x for x in rows(p) if not x.get("missing10") and not x.get("deleted")])
        == 293
        and not p.locator(".fileError").count()
    )
    stamp(p, "verified-after")
    p.locator(".fileMeta button[aria-expanded=false]").click()
    p.get_by_role("button", name="预览 00正文.txt", exact=True).click()
    expect(p.locator(".filePreview pre").first).to_contain_text("测试数据")
    assert not p.locator(".fileError").count()
    print("PASS directories preview")

    measurements = [
        t for t in rows(p) if t["title"] == "测量10.csv" and not t.get("missing10")
    ]
    assert measurements
    parent = entry(
        "experiment", "阶段复核", projectId=pid, exp10=True, number10="EP001"
    )
    batch = entry(
        "experiment",
        "本批核对",
        projectId=pid,
        exp10=True,
        number10="EP001-01",
        experimentId=parent["id"],
        links10=[m["id"] for m in measurements],
        tags=["独立核算"],
    )
    ref = entry("reference", "无附件题录", projectId=pid, doi="10.1111/test10")
    commit88(p, [parent, batch, ref])
    pickProject(p, project["title"])
    nav(p, "数据")
    query = p.get_by_placeholder("搜索文件、目录、标签或编号")
    names = p.locator(".fileName10 strong")
    query.fill("raw")
    expect(names.last).to_contain_text("测量10.csv")
    assert "测量2.csv" in names.first.inner_text() and all(
        "测量" in name for name in names.all_inner_texts()
    )
    expect(p.locator(".fileName10 .localMeta88").first).to_contain_text("B")
    query.fill("独立核算")
    expect(names).to_have_count(1)
    expect(names).to_have_text("测量10.csv")
    expect(
        p.locator('.fileTools100 button[aria-label^="来源与关联"]').first
    ).to_have_text("EP001-01")
    query.fill("EP001-01")
    expect(names).to_have_text("测量10.csv")
    query.fill("")
    button("筛选").click()
    p.get_by_role("combobox", name="实验批次").click()
    p.get_by_role("option", name="EP001-01 本批核对").click()
    expect(names).to_have_text("测量10.csv")
    print("PASS path, natural sort, merged file usage, tag, batch filter and code")
    button("清空").click()
    query.fill("无附件题录")
    expect(names).to_have_count(0)
    button("项目资源").click()
    p.get_by_placeholder("搜索项目资源").fill("无附件题录")
    expect(
        p.get_by_role("cell", name="无附件题录", exact=True).get_by_role(
            "button", name="无附件题录", exact=True
        )
    ).to_be_visible()
    print("PASS project resources include references outside files")


def drag88(p):
    project = entry("project", "日程交互验证")
    pid = project["id"]
    task = entry(
        "task",
        "比对稿件",
        projectId=pid,
        minutes88=45,
        status="todo",
        dueOn="2027-02-15",
    )
    old = entry("experiment", "旧编号", projectId=pid, exp10=True, number10="EXP-003")
    commit88(p, [project, task, old])
    try:
        commit88(
            p,
            [
                entry(
                    "experiment",
                    "重复编号",
                    projectId=pid,
                    exp10=True,
                    number10="exp-003",
                )
            ],
        )
    except Exception as e:
        assert "编号已占用" in str(e), e
    else:
        raise Exception("duplicate was accepted")
    archived = next(x for x in rows(p) if x["id"] == old["id"])
    commit88(p, [{**archived, "deleted": True}])
    try:
        commit88(
            p,
            [
                entry(
                    "experiment",
                    "重复编号",
                    projectId=pid,
                    exp10=True,
                    number10="EXP-003",
                )
            ],
        )
    except Exception as e:
        assert "编号已占用" in str(e), e
    else:
        raise Exception("reused number")
    print("PASS native duplicates and recycle bin")
    pickProject(p, project["title"])

    def click(s):
        p.get_by_role("button", name=s, exact=True).first.click()

    def actual():
        return next(t for t in rows(p) if t["id"] == task["id"])

    nav(p, "实验")
    click("新建实验")
    p.get_by_label("记录名称").fill("次轮核对")
    p.wait_for_timeout(1360)
    assert next(t for t in rows(p) if t["title"] == "次轮核对")["number10"] == "EXP-004"
    nav(p, "日程与任务")
    click("切换工作视图")
    click("日历")

    def drag(src, dst):
        payload = p.evaluate_handle("new DataTransfer()")
        src.dispatch_event("dragstart", {"dataTransfer": payload})
        dst.dispatch_event("dragover", {"dataTransfer": payload})
        dst.dispatch_event("drop", {"dataTransfer": payload})
        p.wait_for_timeout(750)

    drag(
        p.locator(".pending88 button").first,
        p.locator('button.slot[aria-label*="10:00"]').first,
    )
    row = actual()
    assert (
        row["time"] == "10:00"
        and row["endTime"] == "10:45"
        and row["dueOn"] == task["dueOn"]
    ), row
    print("PASS slot", row["date"], row["time"], row["endTime"])
    stamp(p, "calendar-drop")
    drag(
        p.locator(".clockTile").filter(has_text="比对稿件").first,
        p.locator(".pending88"),
    )
    assert (
        not actual().get("date")
        and not actual().get("time")
        and actual()["dueOn"] == task["dueOn"]
    )
    print("PASS unscheduled", actual().get("dueOn"))
    click("收起日程")
    nav(p, "实验")
    nav(p, "日程与任务")
    click("切换工作视图")
    click("日历")
    assert not p.locator(".sideDay").count()
    for s in ["月", "年", "日", "周"]:
        click("切换时间跨度")
        p.locator(".popover").get_by_role("button", name=s, exact=True).click()
        p.wait_for_timeout(180)
    print("PASS 4 calendar views")
    p.locator('button.slot[aria-label*="10:00"]').first.click()
    expect(p.locator("body")).to_contain_text("新建任务")
    print("PASS create on empty slot")
    p.keyboard.press("Escape")
    click("工作区快捷设置")
    click("上移 收集箱")
    assert (
        p.locator(".shortcuts88 button").nth(1).get_attribute("aria-label") == "收集箱"
    )
    click("恢复默认")
    assert (
        p.locator(".shortcuts88 button").nth(1).get_attribute("aria-label")
        == "日程与任务"
    )
    print("PASS custom quick routes")


def ocrtest88(p):
    data = p.evaluate("""() => {
 const c=document.createElement('canvas'); c.width=910;c.height=155;const ctx=c.getContext("2d")
 ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.font="42px Arial";ctx.fillStyle="#161616"
 ctx.fillText("Long term follow up",30,64);ctx.fillText("DOI 10.1234/sample",30,125)
 return c.toDataURL("image/png").split(",")[1]
 }""")
    if "--raw" in sys.argv:
        print("OCR result", invoke(p, "read_citation_image", data=data))
        return
    project = entry("project", "截图识别", restricted=True)
    commit88(p, [project])
    pickProject(p, project["title"])
    nav(p, "文献")
    p.get_by_role("button", name="添加文献", exact=True).click()
    box = p.locator(".import88 textarea")
    box.evaluate(
        """(el,d)=>{
   let transfer=new DataTransfer()
   transfer.items.add(new File([Uint8Array.from(atob(d),a=>a.charCodeAt(0))],"clip.png",{type:"image/png"}))
   el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:transfer,bubbles:true,cancelable:true}))
 }""",
        data,
    )
    p.wait_for_timeout(1800)
    print("OCR", box.input_value(), p.locator(".import88").inner_text())
    assert "10.1234/sample" in box.input_value().lower()
    assert len(rows(p)) == 1
    print("PASS paste and OCR, preview only")


def navigation88(p):
    project = entry("project", "界面核对")
    pid = project["id"]
    label = "安排周报与全文的复核时间" * 7
    task = entry("task", label, projectId=pid, status="todo", minutes88=45)
    commit88(
        p,
        [project, task, entry("paper", "阶段稿件", projectId=pid, writingType="报告")],
    )
    pickProject(p, project["title"])

    def button(s):
        return p.get_by_role("button", name=s, exact=True).first

    button("切换项目").click()
    chooser = p.locator(".popover").last
    expect(chooser).to_contain_text("管理项目")
    expect(chooser).to_contain_text("新建项目")
    expect(chooser).not_to_contain_text("归档")
    p.keyboard.press("Escape")
    print("PASS project menu")
    sidebar = p.locator(".side10")
    sidebar.locator(".sideTop10 button").last.click()
    p.mouse.move(630, 270)
    p.wait_for_timeout(440)
    assert sidebar.bounding_box()["x"] < -185, sidebar.bounding_box()
    p.mouse.move(2, 230)
    p.wait_for_timeout(470)
    assert abs(sidebar.bounding_box()["x"]) < 2, sidebar.bounding_box()
    sidebar.locator(".sideTop10 button").last.click()
    p.mouse.move(730, 350)
    p.wait_for_timeout(440)
    assert abs(sidebar.bounding_box()["x"]) < 2
    print("PASS sidebar collapse, hover, pin")
    nav(p, "写作")
    expect(p.get_by_placeholder("搜索稿件")).to_be_visible()
    expect(button("新建稿件")).to_be_visible()
    print("PASS manuscript terms")
    nav(p, "日程与任务")
    button("切换工作视图").click()
    button("日历").click()
    tools = p.locator(".calendarTools")
    expect(tools.locator("h2")).to_have_count(1)
    expect(tools.locator(".projFilter")).to_have_text(project["title"])
    expect(p.locator(".pending88 button").first).to_have_text(label)
    full = p.locator(".pending88 button").first.evaluate(
        "(el)=>Array.from(el.attributes).map(a=>a.value)"
    )
    assert label in full, full
    print("PASS calendar project scope and full title")
    head = tools.locator("h2").bounding_box()
    today = tools.get_by_role("button", name="今天", exact=True).bounding_box()
    assert abs(head["y"] + head["height"] / 2 - today["y"] - today["height"] / 2) < 5
    current = p.locator(".weekHead.today")
    expect(current).to_have_count(1)
    other = p.locator(".weekHead:not(.today)").first
    other.click()
    expect(other).to_have_attribute("aria-pressed", "true")
    expect(current).to_have_attribute("aria-pressed", "false")
    assert current.locator("strong").evaluate(
        "el=>getComputedStyle(el).backgroundColor"
    ) != other.locator("strong").evaluate("el=>getComputedStyle(el).backgroundColor")
    print("PASS visible calendar hierarchy, selected date distinct from today")
    stamp(p, "calendar-ui")
    sidebar.get_by_role("button", name="实验", exact=True).hover()
    sidebar.get_by_role("button", name="在实验中添加", exact=True).click()
    p.get_by_label("记录名称", exact=True).fill("按位置记录")
    p.wait_for_timeout(1500)
    item = next(t for t in rows(p) if t["title"] == "按位置记录")
    assert item["kind"] == "experiment" and item["projectId"] == pid
    expect(p.locator(".path88")).to_contain_text("按位置记录")
    p.locator(".path88").get_by_role("button", name="实验", exact=True).click()
    expect(button("新建实验")).to_be_visible()
    assert sidebar.get_by_role("button", name="实验", exact=True).count() == 1
    print("PASS create in section, single sidebar entry and breadcrumb return")


def details88(p):
    project = entry("project", "资料核验")
    pid = project["id"]
    ref = entry(
        "reference",
        "协作项目记录",
        projectId=pid,
        authors="Chen R",
        journal="Journal QA",
        year="2026",
        doi="10.1234/example",
        tags=["文献"],
        abstract="仅供界面自动测试的摘要。",
    )
    other = entry("reference", "标签来源", projectId=pid, tags=["协作", "回顾"])
    template = entry(
        "method",
        "观察模板",
        projectId=pid,
        template8=True,
        body="会前确认记录版本",
        number10="TP001",
    )
    commit88(p, [project, ref, other, template])
    pickProject(p, project["title"])

    def btn(s):
        return p.get_by_role("button", name=s, exact=True).first

    nav(p, "文献")
    p.locator(".content8").get_by_text("协作项目记录", exact=True).first.click()
    expect(p.locator(".citation88")).to_have_text(
        "Chen R · Journal QA · 2026 · 10.1234/example"
    )
    expect(p.locator(".abstract88")).to_contain_text(ref["abstract"])
    btn("添加标签").click()
    p.locator(".rules88 button").filter(has_text="协作").first.click()
    box = p.get_by_placeholder("输入标签")
    expect(box).to_have_value("协作")
    assert next(t for t in rows(p) if t["id"] == ref["id"])["tags"] == ["文献"]
    box.press("Enter")
    p.wait_for_timeout(1450)
    assert set(next(t for t in rows(p) if t["id"] == ref["id"])["tags"]) == {
        "文献",
        "协作",
    }
    print("PASS reference details, suggested tag not applied before confirmation")
    nav(p, "会议与汇报")
    btn("新建会议与汇报").click()
    p.get_by_label("记录名称", exact=True).fill("例会")
    field = p.get_by_label("会议链接", exact=True)
    expect(field).to_have_count(0)
    btn("属性").click()
    field.fill("https://example.org/meeting")
    btn("使用模板").click()
    p.locator(".popover button").filter(has_text="汇报").first.click()
    p.wait_for_timeout(1580)
    meeting = next(t for t in rows(p) if t["title"] == "例会")
    assert (
        meeting["meetingUrl88"] == "https://example.org/meeting"
        and "汇报主题" in meeting["body"]
    )
    btn("在侧栏查看大纲").click()
    expect(p.locator(".sideNav88 nav")).to_be_visible()
    p.locator(".sideNav88").get_by_role("button", name="会议记录", exact=True).click()
    btn("返回文件夹").click()
    print("PASS optional meeting link, report template and document navigation")
    nav(p, "实验")
    btn("新建实验").click()
    p.get_by_label("记录名称", exact=True).fill("按模板记录")
    folder = p.get_by_label("实验文件夹", exact=True)
    expect(folder).to_have_count(0)
    btn("属性").click()
    folder.fill("计划/月份")
    folder.press("Tab")
    btn("使用模板").click()
    p.locator(".popover button").filter(has_text="观察模板").first.click()
    p.wait_for_timeout(1600)
    x = next(t for t in rows(p) if t["title"] == "按模板记录")
    assert x["templateId"] == template["id"] and x["templateRev88"] == 1
    assert template["body"] in x["body"] and x["folder11"] == "计划/月份"
    print("PASS optional property and inserting a saved template")
    btn("使用模板").click()
    btn("正文存为模板").click()
    p.wait_for_timeout(1450)
    if p.get_by_role("button", name="创建", exact=True).count():
        btn("创建").click()
        p.wait_for_timeout(1100)
    copies = [r for r in rows(p) if r.get("template8") and r["id"] != template["id"]]
    assert len(copies) == 1 and template["body"] in copies[0]["body"]
    print("PASS user template saved from document")


if __name__ == "__main__":
    cases = {
        "flow": flow88,
        "docs": docs88,
        "pdf": pdf88,
        "accept": accept88,
        "drag": drag88,
        "ocrtest": ocrtest88,
        "navigation": navigation88,
        "details": details88,
    }
    if len(sys.argv) != 2 or sys.argv[1] not in cases:
        raise SystemExit("choose one case: " + ", ".join(cases))
    run88(cases[sys.argv[1]])
