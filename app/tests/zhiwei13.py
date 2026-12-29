"""Run the actual desktop tool loop with a local streaming model fixture and an isolated workspace."""
from native2 import *
model, token = "qa", "local-test"
requests = []
class Reply(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        requests.append(req)
        i = len(requests)
        steps=[("project_chronicle",dict(days="7")),("memory_search",dict(query="周五")),("memory_update",dict(id="pref",text="周四整理数据"))]
        if i<=len(steps):
            name,args=steps[i-1]
            delta={"tool_calls":[{"index":0,"id":"local"+str(i),"type":"function","function":{"name":name,"arguments":json.dumps(args)}}]}
        else:
            delta={"content":"已记下周四整理数据。"}
        obj={"choices":[{"delta":delta,"finish_reason":"tool_calls" if i<=3 else "stop"}]}
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.end_headers()
        self.wfile.write(('data: '+json.dumps(obj)+'\n\ndata: [DONE]\n\n').encode())

server = http.server.ThreadingHTTPServer(("127.0.0.1",0),Reply)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        with session(pw) as p:
            p.set_default_timeout(7000)
            import uuid
            ws=snapdata(p)['workspaceId']
            now=p.evaluate("new Date().toISOString()")
            def rec(k,t,**kw):return dict(id=str(uuid.uuid4()),kind=k,title=t,body="",rev=0,status="todo",createdAt=now,updatedAt=now,**kw)
            project=rec("project","晨星质量复核")
            sheet=b"code,visit,score\nA,1,6\nA,2,10\nB,1,\nC,1,10\n"
            ff=invoke(p,"store_file",workspaceId=ws,name="synthetic.csv",data=base64.b64encode(sheet).decode())
            data=rec('dataset','模拟评分表',projectId=project['id'],files=[ff])
            rows=[project,data]
            exp=rec("experiment","随访一致性复核",projectId=project["id"],exp10=True,serial10=1,number10="EXP-001")
            batch=rec("experiment","首次质控",projectId=project["id"],experimentId=exp["id"],exp10=True,serial10=1,number10="B-001")
            rows.extend([exp,batch])
            invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=rows)
            p.reload();p.wait_for_timeout(550)
            click(p,"切换项目");click(p,project["title"]);p.wait_for_timeout(270)
            click(p,'设置');click(p,'智能体');click(p,'模型与供应商')
            p.get_by_placeholder("连接名称").fill("临时联调")
            addr=f"http://127.0.0.1:{server.server_port}/chat/completions"
            p.get_by_label("完整对话接口").fill(addr)
            p.get_by_label("模型 ID",exact=True).fill(model)
            p.get_by_label("API Key",exact=True).fill(token)
            click(p,'仅本次')
            p.get_by_text("仅在本次打开期间使用",exact=True).wait_for()
            assert token not in p.evaluate("JSON.stringify(localStorage)")
            p.keyboard.press('Escape');p.wait_for_timeout(450)
            phase='open'
            click(p,'智能工作台')
            p.locator('.desk').wait_for()
            prefs="ros.six."+ws+".memory"
            p.evaluate("""([ws,pid,k,source])=>{
              localStorage[k]=JSON.stringify([{id:"pref",text:"周五整理数据",include:true,pinned:true,project:pid},{id:"other",project:"unrelated",text:"HIDDEN_MEMORY",include:true}])
              const key="runtime5."+ws+".chat."+pid+".list8"
              const old=JSON.parse(localStorage[key]||"[]")
              old.push({id:"old",at:Date.now()-86400000,turns:[{at92:Date.now()-86400000,q:"上周记录怎么写？",text:"FOLLOWUP_QA",ids:[source]}]})
              localStorage[key]=JSON.stringify(old)
              dispatchEvent(new Event("ros-pulse"))
            }""",[ws,project["id"],prefs,batch["id"]])
            p.get_by_label("任务描述").fill("回顾最近一周的项目足迹，把整理数据的偏好从周五改为周四。")
            click(p,"发送")
            for _ in range(100):
                p.wait_for_timeout(180)
                if p.locator(".preview10:visible").count():click(p,"确认发送")
                elif p.locator(".review8:visible").count():click(p,"全部接受")
                elif len(requests)>=4 and not p.locator(".working7").count():break
            p.wait_for_timeout(400)
            assert len(requests)==4,len(requests)
            assert "HIDDEN_MEMORY" not in json.dumps(requests)
            tools=[m["content"] for m in requests[-1]["messages"] if m.get("role")=="tool"]
            assert len(tools)==3 and "FOLLOWUP_QA" in tools[0] and "首次质控" in tools[0],str(tools)[:420]
            assert "pref" in tools[1] and "staged" in tools[2]
            print("PASS scoped chronicle, past conversation and batch, memory search and correction")
            def check(p):
                data=p.evaluate("k=>JSON.parse(localStorage[k])",prefs)
                assert len(data)==2 and data[0]["text"]=="周四整理数据" and data[0]["pinned"] and data[1]["text"]=="HIDDEN_MEMORY"
            check(p)
        with session(pw) as p:
            check(p)
            print("PASS corrected in place after restart, unrelated project unchanged")
finally:
    server.shutdown()
