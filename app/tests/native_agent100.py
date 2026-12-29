"""Real desktop IPC with a local, deterministic Chat endpoint and a synthetic grant."""
from native100 import *
import threading,http.server,contextlib
requests=[]
class Model(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        payload=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        requests.append(payload["messages"][0]["content"])
        result=dict(answer="已读取选中的说明，建议保存一份摘要。",roles={"README.md":"doc"},changes=[dict(to="report/summary.md",text="Selected: inside")],script="print(6 * 7)")
        if len(requests)>1:
            result["changes"]=[dict(to="lost.md",**{"from":"ignored.md"})]
        out=json.dumps(dict(choices=[dict(message=dict(content=json.dumps(result,ensure_ascii=False)))]),ensure_ascii=False).encode()
        self.send_response(200);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(out)));self.end_headers();self.wfile.write(out)
def verify():
  with http.server.ThreadingHTTPServer(("127.0.0.1",0),Model) as server,sync_playwright() as pw,session(pw) as p:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    p.set_default_timeout(10000)
    folder=temp/'qa';folder.mkdir()
    (folder/"README.md").write_text("INSIDE_1841",encoding='utf8')
    (folder/"ignored.md").write_text("OUTSIDE_2730",encoding='utf8')
    for i in range(5):(folder/("file%d.txt"%i)).write_text("other",encoding='utf8')
    pid=str(uuid.uuid4());ws=invoke(p,"workspace")['workspaceId']
    token=str(uuid.uuid4())
    path=temp/'isolated'/'Profile'/('link-'+token+'.json')
    path.write_text(json.dumps(dict(workspace=ws,roots=['\\\\?\\'+str(folder.resolve())],cache={})),encoding='utf8')
    invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=[dict(kind='project',title='目录验收',body='',id=pid,rev=0,restricted=False,createdAt="2026-01-01T00:00:00.000Z",studio=dict(id=token,root="qa",files=7,checked="2026-01-01"))])
    profile=dict(name="QA",endpoint="http://127.0.0.1:%d/v1/chat/completions"%server.server_port,protocol="Chat",model="fixture",budget=40000)
    p.evaluate("p=>localStorage.setItem('agent.profiles3',JSON.stringify([p]))",profile)
    p.reload();p.locator('.side10').wait_for();enter(p,pid)
    click(p,"保存目录分类")
    expect(p.locator(".fileStatus")).to_contain_text("已登记")
    click(p,"选用 README.md")
    composer=p.locator(".agentInput textarea").first
    composer.fill("Read selected file and prepare a summary")
    composer.press("Enter")
    expect(p.locator(".fileStatus")).to_contain_text("请先确认")
    assert not requests
    p.get_by_label("允许本轮发送给",exact=False).check();composer.press("Enter")
    expect(p.locator('.inlineFiles')).to_contain_text("文件变更")
    assert not (folder/"report").exists()
    assert len(requests)==1 and 'INSIDE_1841' in requests[0] and 'OUTSIDE_2730' not in requests[0] and 'ignored.md' not in requests[0]
    p.get_by_label("已审阅目标路径",exact=False).check()
    click(p,"应用变更")
    expect(p.locator(".fileStatus")).to_contain_text("已应用文件变更")
    assert (folder/"report/summary.md").read_text()=="Selected: inside"
    print("PASS explicit model scope, proposal, approval, written output and registration",flush=True)
    click(p,"选用 README.md")
    p.get_by_label("允许本轮发送给",exact=False).check()
    composer.fill("Review again");composer.press("Enter")
    expect(p.locator(".fileStatus")).to_contain_text("未选择的文件")
    assert (folder/"ignored.md").read_text()=="OUTSIDE_2730" and not (folder/"lost.md").exists()
    print("PASS out-of-scope edit rejected",flush=True)
    server.shutdown()
if __name__=="__main__":verify()
