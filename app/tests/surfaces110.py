"""Native smoke checks in a new workspace. No keys, profile or personal project required."""

import sys, re
from desktop88 import (
    run88,
    rows,
    commit88,
    entry,
    nav,
    click,
    pickProject,
    expect,
    stamp,
    temp,
)
from ui89 import inspect_js


def inspect(p, name, widths=(1260, 650)):
    for w in widths:
        p.set_viewport_size({"width": w, "height": 740})
        p.mouse.move(w - 57, 620)
        p.wait_for_timeout(440)
        stamp(p, name + "-" + str(w))
        faults = p.evaluate(inspect_js)
        if faults:
            print("CHECK", name, w, str(faults)[:240], flush=True)
    p.set_viewport_size({"width": 1300, "height": 840})
    p.wait_for_timeout(330)


def empty(p):
    pr = entry("project", "晚星 · 文献与数据整理")
    commit88(p, [pr])
    pickProject(p, pr["title"])
    for name, tag in [
        ("总览", "overview"),
        ("日程与任务", "agenda"),
        ("实验", "lab"),
        ("会议与汇报", "talk"),
        ("数据", "data"),
        ("写作", "write"),
        ("文献", "lit"),
        ("收集箱", "inbox"),
    ]:
        nav(p, name)
        inspect(p, tag, (960, 560))
    for name, tag in [
        ("切换项目", "switch"),
        ("工作区快捷设置", "shortcuts"),
        ("添加分类", "category"),
        ("全局搜索", "search"),
        ("设置", "settings"),
    ]:
        click(p, name)
        inspect(p, tag, (700,))
        p.keyboard.press("Escape")
        p.wait_for_timeout(350)
    assert len(rows(p)) == 1
    print("PASS empty pages and menus")


def book(p):
    parts = [
        dict(key=k, title=v)
        for k, v in zip(
            ["papers", "experiments", "files", "meetings", "writing"],
            ["文献", "实验", "数据", "会议与汇报", "写作"],
        )
    ]
    parts += [dict(key="folder" + str(i), title=f"资料分类 {i}") for i in range(28)]
    parts += [
        dict(key="inside", parent="folder26", title="原始资料"),
        dict(key="inner", parent="inside", title="分组"),
    ]
    pr = entry("project", "晨光 · 课题记录", sections10=parts)
    method = entry("method", "核查顺序", projectId=pr["id"], body="复核原始数据")
    commit88(p, [pr, method])
    pickProject(p, pr["title"])
    nav(p, "实验")
    click(p, "新建实验")
    p.get_by_label("记录名称", exact=True).fill("文档与资料")
    editor = p.locator(".book88 .ProseMirror").first
    editor.click()
    p.keyboard.insert_text("核对回访记录")
    p.keyboard.press("Enter")
    p.get_by_title("插入清单", exact=True).click()
    p.keyboard.insert_text("检查附件")
    p.keyboard.press("Enter")
    p.keyboard.press("Enter")
    p.get_by_title("插入表格", exact=True).click()
    expect(editor.locator("table")).to_have_count(1)
    p.keyboard.insert_text("日期")
    click(p, "引用方法")
    p.locator(".lookup88 button").first.click()
    p.locator(".book88 input[type=file]").first.set_input_files(
        {"name": "review.csv", "mimeType": "text/csv", "buffer": b"day,n\n1,20\n2,30"}
    )
    p.wait_for_timeout(1550)
    result = next(t for t in rows(p) if t["title"] == "文档与资料")
    print("CONTENTS", result["body"][:260], flush=True)
    assert (
        "检查附件" in result["body"]
        and "日期" in result["body"]
        and "核查顺序" in result["body"]
        and len(result["files"]) == 1
    )
    click(p, "资料与关联")
    expect(p.locator(".inspector110")).to_contain_text("review.csv")
    inspect(p, "attached", (1340, 840, 560))
    click(p, "收起资料")
    side = p.locator(".sideScroll10")
    side.locator(".sideRow10").filter(has_text="资料分类 26").locator(".fold10").click()
    expect(side.get_by_text("原始资料", exact=True)).to_have_count(0)
    old = side.evaluate("e=>e.scrollTop")
    assert old > 0
    click(p, "在侧栏查看大纲")
    click(p, "返回文件夹")
    p.wait_for_timeout(300)
    expect(side.get_by_text("原始资料", exact=True)).to_have_count(0)
    assert abs(side.evaluate("e=>e.scrollTop") - old) < 2
    print("PASS nested navigation, attachments, table and task list")


def tabs(p):
    pr = entry("project", "编辑位置")
    title = ["项目进展", "撰写计划"]
    commit88(
        p,
        [pr]
        + [
            entry(
                "paper",
                t,
                projectId=pr["id"],
                body="## 周报\n\n审阅 **多次修订**，保留引文。\n\n- 第一段\n- 第二段\n\n最后一行",
            )
            for t in title
        ],
    )
    pickProject(p, pr["title"])

    def open_item(t):
        nav(p, "写作")
        p.locator(".entry8").filter(has_text=t).first.locator("button.line8").click()
        expect(p.locator(".docScroll8 .ProseMirror").first).to_contain_text("最后一行")

    for t in title:
        open_item(t)
    editor = p.locator(".docScroll8 .ProseMirror").first
    editor.locator("strong").first.evaluate(
        """e=>{const s=getSelection(); const range=new Range(); range.selectNodeContents(e);e.closest('[contenteditable]').focus();s.removeAllRanges();s.addRange(range)}"""
    )
    p.wait_for_timeout(500)
    assert p.evaluate("getSelection().toString()") == "多次修订"
    cells = p.locator(".documentTabs88 .tabText88")
    cells.first.click()
    p.wait_for_timeout(500)
    cells.nth(1).click()
    p.wait_for_timeout(650)
    value = p.evaluate("getSelection().toString()")
    print("RESTORED", value, flush=True)
    stamp(p, "range")
    assert value == "多次修订"
    cells.first.drag_to(cells.nth(1))
    expect(cells.first).to_have_text(title[1])
    print("PASS moved tabs and rich selections")
    nav(p, "数据")
    p.locator(".data10").evaluate(
        """el=>{const t=new DataTransfer();t.items.add(new File(["id,value\\n1,9"],"weekly.csv",{type:"text/csv"}));el.dispatchEvent(new DragEvent("drop",{dataTransfer:t,bubbles:true,cancelable:true}))}"""
    )
    click(p, "保存副本")
    expect(p.locator(".drop11")).to_have_count(0)
    assert (
        len(
            [
                t
                for t in rows(p)
                if t["kind"] == "sourcefile" and t["files"][0]["name"] == "weekly.csv"
            ]
        )
        == 1
    )
    click(p, "更多数据操作")
    inspect(p, "add-file", (720,))
    print("PASS file drag and copy")


def ocr(p):
    pr = entry("project", "公开题录匹配")
    commit88(p, [pr])
    pickProject(p, pr["title"])
    nav(p, "文献")
    click(p, "添加文献")
    box = p.locator(".import88 textarea")
    box.evaluate("""async el=>{
        const c=document.createElement("canvas");c.width=840;c.height=108;const ctx=c.getContext("2d");
        ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle="black";ctx.font="46px Arial";ctx.fillText("DOI 10.1136/bmj.n71",30,68);
        const t=new DataTransfer();t.items.add(new File([await new Promise(ok=>c.toBlob(ok))],"citation.png",{type:"image/png"}));
        el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:t,bubbles:true,cancelable:true}))
    }""")
    expect(box).to_have_value(re.compile("10[.]1136/bmj[.]n71", re.I), timeout=9000)
    click(p, "PubMed 匹配")
    expect(p.locator(".citationList88")).to_contain_text("33782057", timeout=65000)
    assert len(rows(p)) == 1
    inspect(p, "ocr", (900, 560))
    click(p, "收录所选")
    expect(p.locator(".import88")).to_have_count(0)
    assert [t.get("pmid") for t in rows(p) if t["kind"] == "reference"] == ["33782057"]
    print("PASS OCR to PubMed, preview and save")


def reminders(p):
    import time
    from native import invoke

    ws = invoke(p, "workspace")["workspaceId"]
    click(p, "设置")
    click(p, "智能体")
    click(p, "Milo 记忆与自动跟进")
    tab = p.locator(".miloPrefs100")
    if tab.get_attribute("open") is None:
        tab.locator("summary").first.click()
    enabled = tab.get_by_role("switch", name="后台提醒")
    enabled.check()
    expect(p.locator(".clock91")).to_contain_text("托盘", timeout=10000)
    stamp(p, "reminder")
    p.keyboard.press("Escape")
    p.wait_for_timeout(420)
    now = int(time.time())
    try:
        status = invoke(
            p,
            "dots_clock",
            workspaceId=ws,
            enabled=True,
            times=[now - 1, now + 10, now + 10],
        )
        print("QUEUE", status, flush=True)
        assert status["enabled"] and status["queued"] == 1
        click(p, "关闭窗口")
        p.wait_for_timeout(800)
        assert not p.is_closed()
        if status["system"] == 0:
            for _ in range(40):
                alerts = [
                    page
                    for page in p.context.pages
                    if page != p and page.locator(".notice91").count()
                ]
                if alerts:
                    break
                p.wait_for_timeout(500)
            assert alerts, "tray popup missing"
            alerts[0].locator(".notice91 button").first.click()
            p.wait_for_timeout(900)
            assert p.evaluate("document.visibilityState") == "visible"
            print("PASS timed tray alert and return")
        else:
            print("PASS registered in Windows scheduler, cancel before delivery")
    finally:
        status = invoke(p, "dots_clock", workspaceId=ws, enabled=False, times=[])
        assert status == dict(system=0, queued=0, enabled=False)
    print("PASS background reminder queue, deduplication and cancellation")


def sessions(p):
    project = entry("project", "跨窗口核对")
    commit88(p, [project])
    pickProject(p, project["title"])
    from native import invoke

    key = (
        "runtime5."
        + invoke(p, "workspace")["workspaceId"]
        + ".chat."
        + project["id"]
        + ".list8"
    )
    p.evaluate(
        """k=>localStorage.setItem(k,JSON.stringify([{id:"same",turns:[{q:"第一轮",text:"从上次的计划继续"}]}]))""",
        key,
    )
    click(p, "智能工作台")
    expect(p.locator(".desk")).to_contain_text("从上次的计划继续")
    click(p, "更多助手选项")
    stamp(p, "more")
    with p.context.expect_page(timeout=14000) as created:
        click(p, "在新窗口打开助手")
    other = created.value
    other.set_default_timeout(9500)
    expect(other.locator(".desk")).to_contain_text("从上次的计划继续", timeout=10000)
    stamp(other, "shared")
    other.evaluate(
        """k=>{let list=JSON.parse(localStorage.getItem(k)); list[0].turns.push({q:"第二轮",text:"已核对今天的资料"});localStorage.setItem(k,JSON.stringify(list))}""",
        key,
    )
    expect(p.locator(".desk")).to_contain_text("已核对今天的资料")
    click(p, "历史")
    p.locator(".sessions9").get_by_role(
        "button", name="重命名", exact=True
    ).first.click()
    name = p.get_by_label("会话名称", exact=True)
    name.fill("记录复盘")
    name.press("Enter")
    click(other, "历史")
    expect(other.locator(".sessions9")).to_contain_text("记录复盘")
    assert (
        len(other.evaluate("k=>JSON.parse(localStorage.getItem(k))[0].turns", key)) == 2
    )
    print("PASS independent WebViews, active conversation refresh and rename")


if __name__ == "__main__":
    run88(
        {
            "reminder": reminders,
            "windows": sessions,
            "book": book,
            "empty": empty,
            "tabs": tabs,
            "ocr": ocr,
        }[sys.argv[1]]
    )
