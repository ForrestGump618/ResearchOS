from smoke import *
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.webkit.launch(timeout=15000)
 page=browser.new_page(viewport={'width':1280,'height':800})
 page.set_default_timeout(5500)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(mock)
 page.goto('http://127.0.0.1:'+str(srv.server_port))
 def click(t):page.get_by_role('button',name=t,exact=True).first.click()
 page.get_by_role('heading',name='时间轴').wait_for()
 click('新建')
 page.get_by_role('textbox',name='标题',exact=True).fill('分组资料')
 page.get_by_role('combobox',name='活动状态').click()
 page.get_by_role('option',name='执行中').click()
 click('创建')
 page.locator('.agendaItem').wait_for()
 click('全局搜索')
 page.locator('[cmdk-input]').fill('分组')
 page.keyboard.press('Enter')
 assert page.get_by_role('textbox',name='标题',exact=True).input_value()=='分组资料'
 assert not errors,errors
 print('PASS Playwright WebKit on Windows, IPC mock, start, create, custom select, lookup, open')
 browser.close()
srv.shutdown()
