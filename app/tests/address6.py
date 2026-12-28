"""Verify user-entered model addresses without contacting a provider."""
from native3 import *
paths=[]
class Service(http.server.BaseHTTPRequestHandler):
 def reply(self,data):
  self.send_response(200)
  self.send_header("Content-Type","application/json")
  self.end_headers()
  self.wfile.write(json.dumps(data).encode())
 def do_GET(self):
  paths.append(("GET",self.path))
  self.reply({"data":[{"id":"fixture"}]})
 def do_POST(self):
  paths.append(("POST",self.path))
  body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
  assert "input" in body
  self.reply({"output":[{"content":[{"text":"原址已收到"}]}]})
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Service)
threading.Thread(target=server.serve_forever,daemon=True).start()
address='http://127.0.0.1:'+str(server.server_port)
try:
 with sync_playwright() as pw:
  with session(pw) as p:
   click(p,'设置');click(p,'智能体');click(p,'模型与供应商')
   p.get_by_placeholder('连接名称').fill('DeepSeek')
   field=p.get_by_label('完整对话接口')
   field.fill("https://api.deepseek.com")
   p.get_by_role('combobox',name='模型协议').click()
   p.get_by_role('option',name='Responses',exact=True).click()
   assert field.input_value()=="https://api.deepseek.com"
   assert not p.locator(".resolved6").count()
   assert "请求地址" not in p.locator(".prefFields").first.inner_text()
   p.get_by_placeholder("连接名称").focus()
   p.wait_for_timeout(350)
   p.screenshot(path=qa2/'panel-section0.png',scale='css')
   p.locator('.leafSection').filter(has=field).first.screenshot(path=qa2/'connection6.png',scale='css')
   click(p,"测试连接")
   p.get_by_text("请点「使用 DeepSeek」匹配对话接口",exact=True).wait_for()
   assert field.input_value()=="https://api.deepseek.com"
   click(p,"使用 DeepSeek")
   assert field.input_value()=="https://api.deepseek.com/chat/completions"
   assert p.get_by_label("模型 ID",exact=True).input_value()=="deepseek-flash"
   assert p.get_by_label("API Key",exact=True).get_attribute("placeholder")=="API Key"
   assert not paths
   p.wait_for_timeout(300)
   p.locator('.leafSection').filter(has=field).first.screenshot(path=qa2/'deepseek6.png',scale='css')
   print("PASS manual DeepSeek setup and mismatch guard")
   p.get_by_role('combobox',name='模型协议').click()
   p.get_by_role('option',name='Responses',exact=True).click()
   field.fill(address)
   click(p,"获取模型列表")
   p.get_by_text("找到 1 个模型",exact=True).wait_for()
   assert field.input_value()==address
   p.get_by_label("模型 ID",exact=True).fill("fixture")
   click(p,"测试连接")
   p.get_by_text("连接正常",exact=True).wait_for()
   assert paths==[("GET","/models"),("POST","/")], paths
   field.fill(address+'/gateway/v1/')
   click(p,'测试连接')
   p.get_by_text("连接正常",exact=True).wait_for()
   assert paths[-1]==("POST","/gateway/v1/"), paths
   field.fill(address)
   p.locator('.pref3 summary').first.click()
   p.get_by_label('仅文本',exact=False).check()
   click(p,'保存配置')
   p.get_by_text('已保存连接',exact=True).wait_for()
   assert p.evaluate("JSON.parse(localStorage.getItem('agent.profiles3'))[0].endpoint")==address
  with session(pw) as p:
   click(p,'智能工作台');send(p,'给出讨论建议');click(p,'确认发送')
   p.locator('.turn article',has_text='原址已收到').wait_for()
   assert paths==[("GET","/models"),("POST","/"),("POST","/gateway/v1/"),("POST","/")],paths
   print("PASS literal Responses root, custom path, explicit model listing, save, restart and send",paths)
finally:
 server.shutdown()
