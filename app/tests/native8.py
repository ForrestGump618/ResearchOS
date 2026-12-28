"""Regression against Windows desktop IPC. The model is a loopback-only SSE replay."""
from native2 import *
calls=[]
plan=[]
class Replay(http.server.BaseHTTPRequestHandler):
 def do_POST(self):
  data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
  names={t['function']['name'] for t in data['tools']}
  calls.append(names)
  action,args=plan.pop(0)
  if args and action=='task_slot':
   import re
   args["id"]=json.loads(data['messages'][-1]['content'])['staged'][0]['id']
  print("stream",len(names),action)
  self.send_response(200);self.send_header('Content-Type','text/event-stream');self.end_headers()
  def frame(delta,reason=None):return 'data: '+json.dumps({'choices':[{'delta':delta,'finish_reason':reason}]},ensure_ascii=False)+'\n\n'
  if action:
   text=frame({'tool_calls':[{'index':0,'id':'op'+str(len(calls)),'function':{'name':action,'arguments':json.dumps(args,ensure_ascii=False)}}]},'tool_calls')
  else:text=frame({'content':args},'stop')
  self.wfile.write((text+'data: [DONE]\n\n').encode())
def run(p):
 def wait(selector):p.locator(selector).first.wait_for(timeout=14000)
 def ask(s):
  p.get_by_label('任务描述').fill(s);click(p,"发送")
 def nav(t):p.locator(".rail").get_by_role("button",name=t,exact=True).click()
 p.evaluate("""endpoint=>localStorage.setItem("agent.profiles3",JSON.stringify([{name:"本机回放",protocol:"Chat",model:"fixture",endpoint,budget:18000,rounds:10}]))""","http://127.0.0.1:"+str(srv.server_port)+"/v1/chat/completions")
 p.locator('.projectGlass8 button').first.click()
 p.get_by_label('名称',exact=True).fill("回访研究")
 click(p,'创建');wait('.overview7')
 nav("写作");p.locator(".head8 .primary").click()
 p.get_by_label('名称',exact=True).fill("待复核初稿")
 click(p,'创建');wait('.ProseMirror')
 p.locator('.ProseMirror').fill("原始笔记")
 p.wait_for_timeout(1300)
 note=next(x for x in live(p) if x['kind']=='paper')
 assert '原始笔记' in note["body"]
 click(p,'智能工作台');wait('.desk')
 click(p,"询问")
 plan.extend([(None,"保留原文")])
 ask("读一下原文")
 wait(".turn .answer7")
 assert 'record_create' not in calls[-1] and 'document_read' in calls[-1]
 print("PASS read scope")
 click(p,"建议")
 plan.extend([("document_revise",dict(id=note["id"],rev=note["rev"],body="已审阅文稿\n\n补充依据")), (None,"建议补充来源")])
 ask("按证据更新全文")
 wait('.review8')
 assert next(x for x in live(p) if x['kind']=='paper')['rev']==note['rev']
 click(p,'全部接受');p.wait_for_timeout(900)
 new=next(x for x in live(p) if x['kind']=='paper')
 assert '已审阅文稿' in new['body'] and new['rev']==note['rev']+1
 print("PASS staged document",new['rev'])
 p.get_by_role("button",name="撤销本次操作",exact=True).last.click()
 p.wait_for_timeout(900)
 restored=next(x for x in live(p) if x["kind"]=="paper")
 assert "原始笔记" in restored["body"] and restored["rev"]>new["rev"]
 print("PASS undo as new version",restored["rev"])
 click(p,"执行")
 plan.extend([("record_create",dict(kind="task",title="复核排期")),("task_slot",dict(id="RECENT",rev=0,title="组会",date=str(date.today()),time="14:00",endTime="14:30")),(None,"完成")])
 ask("创建复核排期，安排组会")
 p.wait_for_timeout(3000)
 print([(t['kind'],t['title'],t['rev']) for t in live(p)])
 t=next(x for x in live(p) if x['kind']=='task')
 ev=next(x for x in live(p) if x['kind']=='event')
 assert t['id']==ev['parentId'] and t["projectId"]==note["projectId"]
 print("PASS linked task and slot")
 click(p,"关闭助手");click(p,"智能工作台")
 wait('.result8')
 click(p,"在新窗口打开助手")
 p.wait_for_timeout(1800)
 pages=p.context.pages
 print("pages",len(pages))
 assert len(pages)>1
 pop=next(t for t in pages if t!=p)
 pop.locator('.fullAI8 .desk').first.wait_for()
 print("PASS independent WebView")
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Replay)
threading.Thread(target=srv.serve_forever,daemon=True).start()
try:
 with sync_playwright() as pw:
  with session(pw) as page:run(page)
finally:srv.shutdown()
