"""Test the whole local desktop tool loop with one repeated SSE call."""
from native2 import *
model, token = "qa", "local-test"
requests = []
resume = "--resume" in sys.argv
reject = "--reject" in sys.argv
partial = "--partial" in sys.argv or reject
class Reply(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        requests.append(req)
        i = len(requests)
        if (partial or resume) and (i == 2 or (partial and i == 3)):
            # No finish reason and no DONE. The broken call must never be applied.
            self.send_response(200)
            self.send_header("Content-Type","text/event-stream")
            self.end_headers()
            self.wfile.write(b'data: {"choices":[{"delta":{"content":"discard-me"}}]}\n\n')
            return
        if i == 1 or i == 2:
            f = {"name": "cohort_save", "arguments":json.dumps(params if i==1 else dict(reversed(list(params.items()))))}
            delta = {"tool_calls":[{"index":0, "id":"save"+str(i), "type":"function", "function":f}]}
        else:
            delta = {"content":"有效人数 2，均值 9。"}
        obj = {"choices":[{"delta":delta, "finish_reason":"tool_calls" if i <= 2 else "stop"}]}
        if not req["stream"]:
            self.send_response(200)
            self.send_header("Content-Type","application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"choices":[{"message":delta,"finish_reason":"stop"}]},indent=2).encode())
            return
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.end_headers()
        self.wfile.write(('data: '+json.dumps(obj)+'\n\ndata: [DONE]\n\n').encode())

server = http.server.ThreadingHTTPServer(("127.0.0.1",0),Reply)
threading.Thread(target=server.serve_forever,daemon=True).start()
sql = """WITH per AS (
  SELECT code, AVG(CAST(score AS REAL)) AS mean_score, COUNT(score) AS n_valid
  FROM cohort
  WHERE score IS NOT NULL AND TRIM(score) <> ''
  GROUP BY code
)
SELECT COUNT(*) AS valid_persons,
       ROUND(AVG(mean_score), 4) AS avg_of_means,
       ROUND(SUM(mean_score), 4) AS sum_of_means
FROM per"""
try:
    with sync_playwright() as pw:
        with session(pw) as p:
            p.set_default_timeout(7000)
            import uuid
            ws=snapdata(p)['workspaceId']
            now="2026-12-20T00:00:00.000Z"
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
            dataset = next(x for x in live(p) if x['kind']=='dataset')
            params = dict(id=dataset['id'], rev=dataset['rev'], sql=sql, batchId=batch['id'], title="评分核算", body="模拟评分复核")
            p.get_by_label("任务描述").fill("核算人均评分并保存到首次质控")
            click(p, "发送")
            for _ in range(100):
                p.wait_for_timeout(200)
                assert not p.locator(".preview10:visible").count()
                if p.locator(".review8:visible").count():
                    if partial:
                        assert not any(x.get("querySnapshot") for x in live(p))
                        if reject:
                            p.locator(".review8").get_by_role("button",name="取消",exact=True).click()
                            break
                        click(p,"保存已完成部分")
                    else: click(p,"全部接受")
                elif len(requests) >= 3 and not p.locator(".working7").count(): break
            p.wait_for_timeout(350)
            assert len(requests) == 3, len(requests)
            ack = requests[-1]["messages"][-1]["content"]
            if resume or partial:
                assert requests[1]["stream"] and not requests[2]["stream"]
                assert requests[1]["messages"]==requests[2]["messages"]
                assert "discard-me" not in p.locator(".desk").inner_text()
            else:
                assert json.loads(ack)["reuse"] and json.loads(ack)["result"]["output"]["rows"]==[[2,9,18]], ack[:350]
            saved = [t for t in live(p) if t.get("querySnapshot")]
            if reject:
                assert not saved and len(live(p)) == 4
                print("PASS cancelled interrupted review without any writes")
            else:
                if resume:
                    p.locator(".turn .steps71 summary").last.click()
                    p.wait_for_timeout(400)
                    p.locator(".desk").screenshot(path=root.parent/"qa11"/"resumed-trace12.png")
                    assert p.locator(".next11").get_by_role("button",name="查看原表").count()==1
                    assert p.locator(".next11").get_by_role("button",name="查看批次").count()==1
                    print("PASS source table and batch navigation on receipt")
                assert len(saved)==1 and saved[0]["origin"]["id"]==data["id"], len(saved)
                assert saved[0]["batchId"]==batch["id"] and saved[0]["experimentId"]==exp["id"]
                assert saved[0]["querySnapshot"]["output"]["rows"] == [[2,9,18]]
                label="partial reviewed" if partial else "stream resumed" if resume else "two identical streamed saves"
                print("PASS "+label+", one durable result, original dataset, batch, experiment and mean 9")
                if not partial and not resume:
                    # The first turn saved a new object. It did not expand this project's permission.
                    p.locator(".side10").get_by_role("button",name="数据",exact=True).click()
                    p.mouse.move(680,620)
                    p.wait_for_timeout(740)
                    p.screenshot(path=root.parent/"qa11"/"saved15.png")
                    for qtext in ["按刚才的结果说说均值", "有效人数有几个？"]:
                        n=p.locator(".turn").count()
                        p.get_by_label("任务描述").fill(qtext)
                        click(p,"发送")
                        p.locator(".turn").nth(n).wait_for()
                        assert not p.locator(".preview10").count()
                    p.wait_for_timeout(300)
                    p.locator(".desk").screenshot(path=root.parent/"qa11"/"followups15.png")
                    assert len(requests)==5
                    assert len([x for x in live(p) if x.get("querySnapshot")])==1
                    click(p,"新建会话")
                    p.get_by_label("任务描述").fill("再看上次结果")
                    click(p,"发送")
                    p.locator(".turn").first.wait_for()
                    assert len(requests)==6
                    context=requests[-1]["messages"][-1]["content"]
                    assert "历史摘录" in context and "有效人数有几个" in context
                    assert "对话摘录 [[" not in context
                    click(p,"参考范围");click(p,"只看已引用的资料")
                    p.get_by_label("任务描述").fill("只看当前引用")
                    click(p,"发送")
                    p.locator(".turn").nth(1).wait_for()
                    assert len(requests)==7
                    limited=requests[-1]["messages"][-1]["content"]
                    assert "有效人数有几个" not in limited and "再看上次结果" not in limited
                    assert not p.locator(".preview10").count()
                    print("PASS direct first message, two followups after save, one result, fresh thread recall and restricted references")
finally:
    server.shutdown()
    server.server_close()
