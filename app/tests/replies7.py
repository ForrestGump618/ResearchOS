"""Render, copy, store, cancel. Only an in-memory provider and clipboard."""
from flow2 import *
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
q=root.parent/'qa7'
q.mkdir(exist_ok=True)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={"width":740,"height":620})
    p.set_default_timeout(8000)
    p.add_init_script(mock+r"""
    localStorage.setItem("agent.profiles3",JSON.stringify([{name:"科研助手",model:"temporary",endpoint:"https://example.org/chat/completions",protocol:"Chat",budget:20000}]))
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>window.copied=t}})
    const ipc=window.__TAURI_INTERNALS__,old=ipc.invoke
    const cb={};let last=0
    ipc.transformCallback=f=>{cb[++last]=f;return last}
    ipc.unregisterCallback=i=>delete cb[i]
    ipc.invoke=async(cmd,args)=>{
      if(cmd==="cancel_agent"){window.stopped=true;return}
      if(cmd!=="stream_agent")return old(cmd,args)
      const fn=cb[args.output.id]
      const follow=JSON.stringify(args.request.follow)
window.follow=follow
const parts=follow.includes("只保留摘要")?["已按补充执行","，只保留摘要。"]:["**随访结果**\n\n","| 组别 | 人数 | 比例 |\n|---|---|---|\n","| A | 1 | 30% |\n| B | 1 | 15% |\n\n","仅作描述。"]
      let index=0
      for (const content of parts){
        await new Promise(r=>setTimeout(r,130))
        fn({index:index++,message:"data: "+JSON.stringify({choices:[{delta:{content}}]})+"\n"})
      }
      fn({index,message:"data: [DONE]\n"})
    }
    """)
    p.goto("http://127.0.0.1:"+str(srv.server_port))
    def click(t):p.get_by_role('button',name=t,exact=True).first.click()
    click("智能工作台");click("数据概况")
    assert "数据集" in p.get_by_label("任务描述").input_value()
    click("发送")
    p.locator(".streaming7").first.wait_for();print("PASS intermediate render")
    p.locator(".turn table").first.wait_for()
    assert p.locator(".turn table tr").count()==3
    p.wait_for_timeout(420)
    foot=p.locator(".replyFoot7").bounding_box()
    field=p.locator(".agentInput").bounding_box()
    assert foot["y"]+foot["height"]<=field["y"],(foot,field)
    print("PASS reply above composer",round(field["y"]-foot["y"]-foot["height"],1))
    click("复制表格");p.wait_for_function("window.copied?.includes('A\\t1\\t30%')")
    click("复制回答");p.wait_for_function("window.copied?.includes('**随访结果**')")
    print("PASS Markdown, TSV and copy")
    p.mouse.move(65,120)
    p.wait_for_timeout(450);p.screenshot(path=q/"reply740.png")
    click("存为笔记")
    p.get_by_label("标题",exact=True).wait_for()
    assert "数据集" in p.get_by_label("标题",exact=True).input_value()
    print("PASS note draft")
    p.reload();click("智能工作台")
    p.get_by_label("任务描述").fill("生成结果")
    click("发送");p.locator(".streaming7").first.wait_for();click("停止")
    p.wait_for_timeout(950);assert p.evaluate("window.stopped===true") and not p.locator(".turn").count()
    print("PASS stop and late response ignored")
    p.reload();click("智能工作台")
    field=p.get_by_label("任务描述")
    field.fill("梳理数据");click("发送");p.locator(".streaming7").first.wait_for()
    assert field.is_visible() and field.is_editable()
    field.fill("只保留摘要");click("补充要求")
    p.wait_for_function("window.follow?.includes('只保留摘要')")
    field.fill("下一轮草稿")
    p.locator(".turn article").first.wait_for()
    p.wait_for_timeout(800)
    assert "已按补充执行" in p.locator(".turn").inner_text() and not p.locator(".turn table").count()
    assert p.evaluate("window.stopped===true") and field.input_value()=="下一轮草稿"
    print("PASS steering, cancelled previous generation, ignored stale result, preserved draft")
    p.screenshot(path=q/"reply-steer740.png")
    assert p.locator(".turn .avatar71").count()==1
    for w,h in [(1440,900),(1024,720),(600,560),(740,620)]:
        p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(380)
        head=p.locator(".turn .avatar71").bounding_box()
        msg=p.locator(".turn .interject71").bounding_box()
        pane=p.locator(".modal.ra-assistant").bounding_box()
        assert msg["x"]+msg["width"]<head["x"] and pane["width"]<=w and pane["width"]>=min(720,w-35),(head,msg,pane)
        assert p.locator(".chatThread").evaluate("t=>t.scrollWidth<=t.clientWidth+1")
        p.screenshot(path=q/f"reply-avatar{w}.png")
        print("PASS avatar on right",w,pane["width"])
    assert p.locator(".composerModel71 .ros-select").first.evaluate("el=>getComputedStyle(el).borderTopWidth==='0px'")
    click("添加资料与工具")
    p.get_by_role("button",name="连接本地项目目录",exact=True).wait_for()
    p.wait_for_timeout(350)
    p.screenshot(path=q/"reply-menu.png")
    p.keyboard.press("Escape")
    assert field.is_visible()
    print("PASS attachment menu and escape")
    b.close()
    srv.shutdown()
