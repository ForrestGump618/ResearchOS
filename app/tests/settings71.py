from flow2 import *
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
q=root.parent/'qa7'
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page()
    p.set_default_timeout(4500)
    issues=[]
    p.on('pageerror',lambda e:issues.append(str(e)))
    p.add_init_script(mock+r"""
    const native=window.__TAURI_INTERNALS__,save=native.invoke
    native.invoke=async(cmd,args)=>{
      if(cmd==="model_list")return [{id:"sample-alpha",effort:["low","medium"],defaultEffort:"medium"},{id:"sample-beta",effort:[]}]
      return save(cmd,args)
    }""")
    p.goto('http://127.0.0.1:'+str(srv.server_port))
    def click(t):p.get_by_role('button',name=t,exact=True).filter(visible=True).first.click()
    def check(s):
        for w,h in [(1150,805),(740,620),(600,570)]:
            p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(210)
            issue=p.evaluate("""()=>[...document.querySelectorAll('.studio71,.settingsGrid71,.settingsNav71,.settingsPage71,.configRow71,.provider71,.pref3,.looks,.configEntry71,.configFoot71')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
            if issue:issues.append([s,w,issue])
            p.screenshot(path=q/f"prefs-{s}-{w}.png")
    click("设置");check("home");click("外观");check("looks");click("智能体");check("agent");click("模型与供应商")
    p.get_by_placeholder("连接名称").fill("科研助手")
    p.get_by_label("完整对话接口").fill("https://api.deepseek.com/chat/completions")
    p.get_by_label("模型 ID",exact=True).fill("deepseek-flash")
    check("model")
    if "--models" in sys.argv:
        p.get_by_label("完整对话接口").fill("https://example.org/v1/chat/completions")
        p.get_by_label("模型 ID",exact=True).fill("")
        click("获取模型列表")
        p.get_by_role("combobox",name="可用模型",exact=True).click()
        p.get_by_role("option",name="sample-alpha").click()
        assert p.get_by_label("模型 ID",exact=True).input_value()=="sample-alpha"
        assert p.locator(".effort71 [aria-pressed=true]").inner_text()=="中"
        p.get_by_role("combobox",name="可用模型",exact=True).click()
        p.get_by_role("option",name="sample-beta").click()
        assert not p.locator(".effort71").count()
        click("获取模型列表")
        print("PASS fetch, select, model-specific default, clear unsupported effort, refetch")
    p.get_by_text("高级参数",exact=True).click();p.locator('.configFoot71').scroll_into_view_if_needed();check('advanced')
    print('issues',issues)
    assert not issues
    browser.close()
srv.shutdown()
