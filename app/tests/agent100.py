"""Replay workbench requests in a fresh browser against the compiled app.

Build from app first, then run python tests/agent100.py. All requests use
in-memory test doubles. No live model, service, or desktop data is used.
"""
import json
import os
from urllib.parse import unquote, urlparse

from smoke import Path, mock, root, sync_playwright

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(Path.home() / "AppData/Local/ms-playwright"))
SITE = "https://fixture.invalid/"
DIST = Path(os.environ.get("ROS_AGENT_TEST_DIST", root / "dist")).resolve()
PROFILE = dict(name="QA", endpoint="https://model.invalid/v1/chat/completions",
               protocol="Chat", model="fixture", budget=40000)
PROJECT = dict(kind="project", id="fixture-project", rev=1, title="测试课题",
               updatedAt="2026", body="PROJECT_SECRET")
MEMO = ["memory_save", {"text": "组会使用中文"}]
NOTE = ["record_create", {"kind": "note", "title": "QA笔记", "body": "测试正文"}]
READ = ["activity_review", {}]
WAIT = "WAIT"
END = "核对结束"
CANCEL = "不要保存，撤销本轮修改，仅回答"
IPC = mock + r"""
const ipc = window.__TAURI_INTERNALS__;
ipc.transformCallback = () => 1;
ipc.unregisterCallback = () => {};
const base = ipc.invoke;
window.calls = [];
window.commits = [];
window.cancels = [];
window.script = [];
window.folderMode = "";
window.addEventListener("ros:studio", e=>window.folderMode = e.detail?.mode);
ipc.invoke = async (name, args={}) => {
  if (name === "commit") {
    // Match IPC serialization. A native reply can bump stored revisions
    // without mutating the caller's in-memory request object.
    args=structuredClone(args);
    commits.push(args.items);
  }
  if (name === "cancel_agent") { cancels.push(args.job); return; }
  if (name === "read_file") return btoa("id,grp\n1,A\n2,B\n");
  if (name === "analyze_table") return {columns:["n_total","n_a","n_b"],rows:[[2,1,1]],inputRows:2};
  if (!["stream_agent","ask_model"].includes(name)) return base(name,args);
  const req = args.request ?? args;
  calls.push({name, job:req.job, text:req.input.text, follow:req.follow,
              offered:req.tools?.map(t=>t.function.name)});
  let reply=script.shift();
  if (reply === "WAIT") {
    await new Promise(resolve=>window.release=resolve);
    reply="迟到的答复";
  }
  if (name === "ask_model") return reply;
  if (reply===undefined) throw Error("没有下一条测试回复");
  const plain = typeof reply === "string";
  const delta = plain ? {content:reply} : {tool_calls:reply.map(([name,params],index)=>({
    index,id:"call_"+calls.length+"_"+index,type:"function",
    function:{name,arguments:JSON.stringify(params)}
  }))};
  args.output.onmessage(JSON.stringify({choices:[{delta,finish_reason:plain?"stop":"tool_calls"}]})+"\n");
  return 1;
};
"""


def serve(route):
    url = route.request.url
    if not url.startswith(SITE):
        return route.abort()
    path = (DIST / (unquote(urlparse(url).path).lstrip("/") or "index.html")).resolve()
    if not path.is_relative_to(DIST) or not path.is_file():
        return route.fulfill(status=404)
    mime = {".js": "text/javascript", ".css": "text/css", ".html": "text/html"}.get(path.suffix)
    route.fulfill(path=path, content_type=mime)


def run(browser, width=1280):
    errors = []
    page = browser.new_page(viewport={"width": width, "height": 810}, service_workers="block")
    page.set_default_timeout(8500)
    page.route("**/*", serve)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.add_init_script(IPC)
    page.goto(SITE)
    launcher = page.locator(".agentLaunch[aria-pressed]")
    desk = page.locator(".agentContainer")
    input_box = desk.get_by_label("任务描述")

    def start(profile=PROFILE, items=None, select_project=False):
        page.evaluate("""([profile,items])=>{
          localStorage.clear();
          if(profile) localStorage.setItem("agent.profiles3",JSON.stringify([profile]));
          localStorage.snapshot=JSON.stringify({workspaceId:"temp",root:"test",items});
        }""", [profile, items or []])
        page.reload()
        launcher.wait_for()
        if select_project:
            page.locator(".project10").click()
            page.locator(".choices10 button", has_text=PROJECT["title"]).click()
        launcher.focus()
        launcher.press("Enter")
        input_box.wait_for()
        page.wait_for_function("document.activeElement?.getAttribute('aria-label')==='任务描述'")

    def button(name):
        return page.get_by_role("button", name=name, exact=True).first

    def scope(name):
        desk.locator(".scope92").click()
        button(name).click()

    def send(prompt, replies):
        page.evaluate("replies=>window.script=replies", replies)
        input_box.fill(prompt)
        input_box.press("Enter")

    def done(answer=END):
        desk.get_by_text(answer, exact=False).last.wait_for()
        desk.get_by_role("button", name="发送", exact=True).wait_for()

    def steer(prompt):
        page.wait_for_function("typeof window.release === 'function'")
        input_box.fill(prompt)
        button("补充要求").click()
        page.evaluate("release()")

    def memory():
        return page.evaluate("JSON.parse(localStorage['ros.six.temp.memory']||'[]')")

    def items():
        return page.evaluate("JSON.parse(localStorage.snapshot).items")

    def paste(count):
        input_box.evaluate(r"""(node,count)=>{
          const d = new DataTransfer();
          for(let i=0;i<count;++i)d.items.add(new File(["a,b\n1,2\n"],"QA_"+i+".csv",{type:"text/csv"}));
          node.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:d}));
        }""", count)

    try:
        for w in [1440, 1024, 740]:
            page.set_viewport_size({"width": w, "height": 800})
            start(None)
            button("连接模型").wait_for()
            assert button("发送").is_disabled()
            input_box.press("Escape")
            page.wait_for_function("document.activeElement?.matches('.agentLaunch[aria-pressed]')")
            print("PASS U05 U08", w, flush=True)
        page.set_viewport_size({"width": width, "height": 810})
        start(items=[PROJECT])
        button("项目与工作环境").click()
        button("测试课题").click()
        desk.locator(".scope92", has_text="当前项目").wait_for()
        scope("只看已引用的资料")
        send("核对资料", [[["document_read", {"id": PROJECT["id"], "rev": 1}]], END])
        done("超出当前项目范围")
        calls = page.evaluate("calls")
        assert len(calls) == 2 and PROJECT["id"] not in calls[0]["text"]
        assert PROJECT["title"] not in calls[0]["text"] and PROJECT["body"] not in json.dumps(calls)
        assert "error" in json.dumps(calls[1]["follow"])
        print("PASS AG1", flush=True)

        start()
        send("新建笔记，并请记住组会使用中文", [[NOTE, MEMO], WAIT, END])
        steer(CANCEL)
        done()
        calls = page.evaluate("calls")
        assert "staged" in json.dumps(calls[1]["follow"])
        assert "record_create" not in calls[-1]["offered"] and "memory_save" not in calls[-1]["offered"]
        assert not page.evaluate("commits.length") and not memory() and not items()
        page.reload()
        assert not memory() and not items()
        print("PASS AG2", flush=True)

        start()
        send("新建笔记", [[NOTE], END])
        done()
        assert page.evaluate("commits.length") == 1
        page.reload()
        assert [x["title"] for x in items()] == ["QA笔记"]
        print("PASS AG2 对照提交", flush=True)

        start()
        send("请记住组会使用中文，并提醒我开会",
             [[MEMO, ["reminder_set", {"day": "2027-02-30", "text": "组会"}]], [READ], END])
        done()
        calls = page.evaluate("calls")
        assert json.dumps(calls[1]["follow"], ensure_ascii=False).count("请核对记忆和日期") == 2
        assert len(calls) == 3 and not memory()
        assert "含 1 次失败" in desk.inner_text()
        page.reload()
        assert not memory()
        print("PASS AG3", flush=True)

        start()
        send("请记住组会使用中文", [[MEMO], WAIT, [["workflow_reset", {}]], [MEMO], END])
        steer("清空暂存，再按原要求记住组会使用中文")
        done()
        page.reload()
        assert [x["text"] for x in memory()] == ["组会使用中文"]
        print("PASS AG4", flush=True)

        start()
        scope("无上下文")
        paste(1)
        input_box.fill("读取附件")
        assert button("发送").is_disabled()
        input_box.press("Enter")
        assert not page.evaluate("calls.length")
        button("切到仅引用").click()
        send("读取附件", [END])
        done()
        assert "QA_0.csv" in page.evaluate("calls[0].text")
        print("PASS AG5", flush=True)

        for mode in ["普通", "无上下文", "纯文本"]:
            start({**PROFILE, "textOnly": mode == "纯文本"})
            if mode == "无上下文":
                scope(mode)
            send("保留我原来的任务", [WAIT])
            page.wait_for_function("typeof window.release === 'function'")
            if mode == "纯文本":
                input_box.fill("这是一份新草稿")
            desk.get_by_role("button", name="停止", exact=True).click()
            page.evaluate("release()")
            page.wait_for_function("cancels.length===1")
            assert page.evaluate("cancels[0] === calls[0].job")
            assert input_box.input_value() == ("这是一份新草稿" if mode == "纯文本" else "保留我原来的任务")
            assert "迟到的答复" not in desk.inner_text()
            assert not page.evaluate("Object.values(localStorage).join('').includes('迟到的答复')")
            print("PASS AG6", mode, flush=True)

        for mode in ["无上下文", "纯文本"]:
            start({**PROFILE, "textOnly": mode == "纯文本"})
            if mode == "无上下文":
                scope(mode)
            send("请给我清单", [WAIT, END])
            steer("加上截止时间")
            done()
            assert page.evaluate("cancels[0] === calls[0].job && calls[0].job !== calls[1].job")
            assert page.evaluate("calls[1].text.includes('用户补充：加上截止时间')")
            assert "迟到的答复" not in desk.inner_text()
            print("PASS AG6 插话抢占", mode, flush=True)

        start()
        send("请记住组会使用中文，并提醒我开会",
             [[MEMO, ["reminder_set", {"day": "2027-02-28", "text": "组会"}]], END])
        done()
        assert {x["text"] for x in memory()} == {"组会使用中文", "组会"}
        print("PASS AG7", flush=True)

        data = dict(kind="dataset", title="测试计数", id="dataset-qa", rev=1, body="", updatedAt="2026",
                    files=[dict(hash="a" * 64, name="test.csv", size=15)])
        start(items=[data])
        query = ["cohort_query", {"id": data["id"], "rev": 1, "sql": "SELECT COUNT(*) AS n_total FROM cohort"}]
        send("请核算总人数", [[query], "最终纳入患者3例"])
        done("总人数还需核对")
        assert "最终纳入患者3例" not in desk.inner_text()
        assert desk.locator("table").last.inner_text().find("n_total") >= 0
        start(items=[data])
        bad = ["cohort_save", {**query[1], "title": "错误分母", "body": "纳入总人数为3人"}]
        send("请保存分析笔记", [[bad], END])
        done("正文人数与结果表不符")
        assert len(items()) == 1 and not page.evaluate("commits.length")
        print("PASS AG8", flush=True)

        start()
        paste(81)
        desk.get_by_text("仅生成目录摘要", exact=False).wait_for()
        assert "81 份原件均略过" in desk.inner_text() and "目录摘要.md" in desk.inner_text()
        button("逐件索引项目目录").click()
        assert page.evaluate("folderMode") == "folder"
        print("PASS W02", flush=True)
        start()
        button("添加资料与工具").click()
        for label in ["从目录建项目", "选择工具", "添加文件", "临时连接目录用于问答"]:
            button(label).wait_for()
        assert not button("整理目录").count()
        print("PASS 目录菜单", flush=True)
        start(items=[{**PROJECT, "restricted": True}, {
            "kind": "dataset", "title": "目录提纲", "body": "1 份原件", "id": "outline",
            "tags": ["原件索引"], "rev": 1, "updatedAt": "2026", "projectId": PROJECT["id"]
        }], select_project=True)
        input_box.fill("帮我摘要")
        button("查看本地资料").wait_for()
        button("关联项目目录").wait_for()
        assert "项目限制外发" in desk.inner_text()
        assert button("发送").is_disabled() and not page.evaluate("calls.length")
        print("PASS U08 项目限制及旧提纲", flush=True)
        start(items=[{**PROJECT, "studio": {"id": "qa", "base": "fixture"}}], select_project=True)
        button("添加资料与工具").click()
        for label in ["从目录建项目", "整理目录", "运行代码", "处理项目文件", "临时连接目录用于问答"]:
            button(label).wait_for()
        print("PASS 已关联项目菜单", flush=True)

        start()
        page.get_by_role("combobox", name="当前模型").click()
        page.get_by_role("option", name="fixture").wait_for()
        page.keyboard.press("Escape")
        button("添加资料与工具").click()
        button("选择工具").click()
        search = desk.locator(".toolList input")
        search.fill("record_create")
        assert "experimentId" not in desk.locator(".toolList").inner_text()
        search.press("Enter")
        form = desk.locator(".toolForm")
        button("关闭工具表单").wait_for()
        assert form.locator("label[data-field]").count() == 15
        assert "experimentId" not in form.inner_text()
        form.locator("[data-field=title] input").fill("核对本月任务清单")
        for w in [1440, 1024, 740]:
            page.set_viewport_size({"width": w, "height": 680})
            assert form.evaluate("el=>el.scrollWidth <= el.clientWidth + 2")
        button("加入计划").click()
        plan = button("生成计划")
        assert "核对本月任务清单" in desk.locator(".toolSteps").inner_text()
        assert plan.evaluate("el=>el.scrollWidth<=el.clientWidth+2 && el.clientWidth>72")
        plan.click()
        checkbox = desk.locator(".reviewRows input[type=checkbox]")
        checkbox.uncheck()
        assert desk.get_by_role("button", name="确认执行 · 0").is_disabled()
        checkbox.check()
        assert desk.get_by_role("button", name="确认执行 · 1").is_enabled()
        button("取消").click()
        assert not page.evaluate("commits.length")
        print("PASS 工具表单、模型下拉、计划按钮与预览复选框", flush=True)

        note = dict(kind="note", id="demo", title="记录", body="原正文", rev=1, updatedAt="2026")
        start(items=[note])
        send("请追加一段文字", [[["record_append", {"id":"demo", "rev":1, "body":"补充内容"}]], END])
        review = desk.locator(".review8")
        review.wait_for()
        assert review.locator(".hunk8").count() == 1
        review.get_by_role("button", name="采用", exact=True).click()
        review.get_by_role("button", name="撤回决定").click()
        review.get_by_role("button", name="拒绝").click()
        review.get_by_role("button", name="取消").click()
        assert not page.evaluate("commits.length") and items()[0]["body"] == "原正文"
        print("PASS 段落审阅、撤回决定与取消", flush=True)
        assert not errors, errors
    except Exception:
        print("页面错误", errors[:4])
        print(page.locator("body").inner_text()[-1200:])
        print("调用摘要", page.evaluate("calls.map(x=>[x.name,JSON.stringify(x.follow)?.slice(-360)])"))
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            run(browser)
        finally:
            browser.close()
