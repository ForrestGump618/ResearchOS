import os,sys,re,contextlib,io,time,json,urllib.request,urllib.error
os.environ.pop('DEBUG',None);os.environ.pop('PWDEBUG',None)
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from native2 import *
out=sys.stdout
phase='init'
def log(*args):print(*args,file=out,flush=True)
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args):return None
checks={}
steps={}
caseGroup=sys.argv[1]
seven=caseGroup=='seven'
final_run=caseGroup=='final' or seven
if final_run: caseGroup='workflow'
path=root.parent/'qa11'/('seven.json' if seven else 'final.json' if final_run else caseGroup+'.json')
path.parent.mkdir(exist_ok=True)
def check(k,v):
 checks[k]=bool(v)
 log('PASS' if checks[k] else 'FAIL',k)
def run(p,model,token):
 global phase
 p.set_default_timeout(9000)
 phase="settings"
 assert not live(p)
 if caseGroup not in ("baseline","cross","papers","workflow","plan","compute"): raise ValueError("suite")
 import uuid
 ws=snapdata(p)['workspaceId']
 now="2026-12-20T00:00:00.000Z"
 def rec(k,t,**kw):return dict(id=str(uuid.uuid4()),kind=k,title=t,body="",rev=0,status="todo",createdAt=now,updatedAt=now,**kw)
 project=rec("project","晨星质量复核")
 sheet=b"code,visit,score\nA,1,6\nA,2,10\nB,1,\nC,1,10\n"
 ff=invoke(p,"store_file",workspaceId=ws,name="synthetic.csv",data=base64.b64encode(sheet).decode())
 data=rec('dataset','模拟评分表',projectId=project['id'],files=[ff])
 rows=[project,data]
 if caseGroup=="compute":
  exp=rec("experiment","随访一致性复核",projectId=project["id"],exp10=True,serial10=1,number10="EXP-001")
  batch=rec("experiment","首次质控",projectId=project["id"],experimentId=exp["id"],exp10=True,serial10=1,number10="B-001")
  rows.extend([exp,batch])
  data.update(links10=[batch["id"]])
 invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=rows)
 p.reload();p.wait_for_timeout(550)
 click(p,"切换项目");click(p,project["title"]);p.wait_for_timeout(270)
 click(p,'设置');click(p,'智能体');click(p,'模型与供应商')
 p.get_by_placeholder("连接名称").fill("临时联调")
 addr="https://api.deepseek.com/chat/completions"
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
 log("session ready")
 picker=p.get_by_role("combobox",name="本次推理等级",exact=True)
 if picker.count():
  picker.click()
  low=p.get_by_role("option",name="关闭",exact=True)
  if low.count():low.first.click()
  else:p.keyboard.press("Escape")
 p.evaluate("""()=>{window.recoveryCount=0;addEventListener("ros-resume",()=>window.recoveryCount++);window.audit9=[];addEventListener('ros-step',e=>window.audit9.push(e.detail))}""")
 def named(name):
  return next((x for x in live(p) if x["title"]==name),{})
 def ask(case,msg,allow=False,retry=True):
  global phase
  phase=case
  before={v['id']:v['rev'] for v in live(p)}
  n=p.locator(".turn").count()
  log("start",case)
  start=time.monotonic()
  p.evaluate("window.audit9=[]")
  p.get_by_label("任务描述").fill(msg);click(p,"发送")
  changed=False
  for j in range(340 if caseGroup=="cross" else 800):
   p.wait_for_timeout(450)
   if p.locator(".preview10:visible").count():
    assert addr.split('/chat')[0] in p.locator(".preview10").inner_text()
    click(p,"确认发送")
    p.wait_for_timeout(250)
    continue
   if p.locator(".review8:visible").count():
    if p.get_by_role("button",name="允许本次发送",exact=True).count():
     value=p.locator(".review8 pre").first.inner_text().strip()
     if allow: log("lookup",value.replace(token,'--')[:120])
     if not allow or not value.startswith("PubMed") or not re.fullmatch(r'PubMed\s+[a-zA-Z0-9_().,"*:\-\[\]\s]+',value):raise ValueError('unexpected service')
     click(p,"允许本次发送")
    elif seven and p.get_by_role("button",name="保存已完成部分",exact=True).count():
     check(case+" interrupted review",False)
     click(p,"保存已完成部分")
    else:
     click(p,'全部接受')
    p.wait_for_timeout(650)
    continue
   if p.locator('.desk .notice[role=alert]:visible').count() and not p.locator('.working7').count():break
   if p.locator('.turn').count()>n and not p.locator('.working7').count():break
  p.wait_for_timeout(650)
  events=p.evaluate('window.audit9')
  steps[case]=events
  log("timing",case,round(time.monotonic()-start,1),"resumes",p.evaluate("window.recoveryCount"))
  success=sorted(set(k for e in events if not e['failed'] for k in e["tools"]))
  failed=sorted(set(k for e in events if e['failed'] for k in e["tools"]))
  ans=p.locator(".turn").last.locator(".answer7").last.inner_text() if p.locator(".turn").count()>n and p.locator(".turn").last.locator(".answer7").count() else p.locator('.desk').inner_text()[-140:]
  log(case,success,failed,[e.get("issue") for e in events if e["failed"]],len(live(p)),ans.replace(token,'--')[:180])
  if p.locator('.working7').count():raise TimeoutError()
  path.write_text(json.dumps(dict(model=model,events=steps,checks=checks),ensure_ascii=False),encoding='utf8')
  if retry and not final_run and caseGroup!="cross" and before=={v['id']:v['rev'] for v in live(p)} and re.search(r'HTTP 5\d\d|网络中断|请求超时|响应中断|连接失败',ans):
   p.wait_for_timeout(2200)
   return ask(case,msg,allow,False)
  return ans
 def day(n):return str(date.today()+timedelta(days=n))
 if caseGroup in ("baseline","cross","workflow","plan"):
  ask("setup",f"请直接在当前项目新建独立实验「随访一致性复核」，下面建批次「首次质控」。给这批加一个任务「核对缺失评分」，排在 {day(2)} 上午九点。只创建这三条。")
  tree=p.locator(".turn .receipt81").last
  if tree.count():
   check("receipt tree",tree.locator(".receiptRow81").evaluate_all("es=>es.map(el=>el.dataset.kind)")==["实验","批次","任务"] and tree.locator(".receiptRow81").evaluate_all("es=>es.map(el=>el.style.paddingInlineStart)")==["0px","15px","30px"])
   check("date action",tree.get_by_title("跳转至对应日期").count()==1)
   check("no redundant create",p.locator(".turn").last.get_by_role("button",name="创建任务",exact=True).count()==0)
  exp=named("随访一致性复核");batch=named("首次质控");task=next((t for t in live(p) if t["kind"]=="task" and t["title"]=="核对缺失评分"),{})
  check("three_only",len(live(p))==5)
  check("hierarchy",exp.get("kind")=="experiment" and batch.get("experimentId")==exp.get("id") and batch.get("kind")=="experiment" and exp.get("exp10"))
  check("task",bool(task) and task.get("batchId")==batch.get("id","?") and task.get("experimentId")==exp.get("id","?") and task.get("date")==day(2))
  if not batch or not task: raise ValueError("missing parent")
  ask("adjust",f"刚才的核对任务改到 {day(4)} 下午三点，保持原有批次和任务身份。再把项目里的「模拟评分表」关联到「首次质控」这个批次，沿用已有数据集。")
  ds=named("模拟评分表");new=named("核对缺失评分")
  check("adjust",new.get("id")==task.get("id","?") and new.get("date")==day(4) and new.get("time")=="15:00" and new.get("batchId")==batch.get("id","?"))
  check("linked",bool(batch) and (ds.get("batchId")==batch["id"] or batch["id"] in ds.get("links10",[]) or ds['id'] in named("首次质控").get("links10",[])))
  if caseGroup=="plan":
   check("storage",token not in p.evaluate("JSON.stringify(localStorage)"))
   return
 if caseGroup in ("baseline","cross","workflow","compute"):
  ans=ask("data","复核模拟评分表，按 code 先计算每人平均 score，空值排除。请用查询算出有效人数和这些人均分的平均值。保存可复算结果，命名为「评分核算」，关联到首次质控。",retry=caseGroup!="compute")
  result=[t for t in live(p) if t.get("querySnapshot")]
  values=[str(v) for row in result[0]["querySnapshot"]["output"]["rows"] for v in row] if result else []
  check("calculated",any(v in ('9.0','9') for v in values) and any(v in ('2.0','2') for v in values) and "9" in ans and "2" in ans)
  check("lineage",len(result)==1 and result[0]["querySnapshot"]["hash"]==ff["hash"] and result[0]["origin"]["id"]==data["id"])
  if result or caseGroup in ("compute","cross"):check("result_linked",bool(result) and (result[0].get("batchId")==batch.get("id","?") or batch.get("id","?") in result[0].get("links10",[])))
 if caseGroup=="workflow":
  if not result:raise ValueError("no saved result")
  ans=ask("journal","把刚才核算出的有效人数和平均值追加到「首次质控」批次的结果与讨论，注明是模拟数据。不要额外建笔记。")
  check("journal",all(k in named("首次质控").get("results10","") for k in ("2","9","模拟")))
  if seven:
   check("journal only",all(named("首次质控").get(k)==batch.get(k) for k in ("body","design10")))
   check("single journal edit",sum(e["tools"].count("lab_entry") for e in steps["journal"] if not e["failed"])==1)
  ans=ask("follow",f"核对缺失评分这件事在等小林回复。他说「{day(6)} 把字典给你」，请记下原话和承诺日期，{day(5)} 早上十点提醒我联系他，之后每三天一次，跳过周末。更新原来的任务。")
  wait=named("核对缺失评分")
  check("follow",wait.get("status")=="waiting" and wait.get("follow")==day(5) and wait.get("dueOn")==day(6) and wait.get("cadence10")==3 and wait.get("weekdays10") and wait.get("contactTime")=="10:00" and bool(wait.get("contacts10")))
 if caseGroup in ("papers","workflow"):
  ans=ask("pubmed","请用 PubMed 检索 sleep duration adults，取一篇英文题录，按真实标题和 PMID 收录到当前项目的文献库，添加一条阅读笔记「待查引用」，只记题录信息。不要调用其他外部来源。",True)
  refs=[t for t in live(p) if t['kind']=='reference']
  check("pubmed",len(refs)==1 and str(refs[0].get("pmid","")).isdigit())
  check("note",len(refs)==1 and any(t.get("origin",{}).get("id")==refs[0]["id"] for t in live(p) if t["kind"]=="note"))
  if caseGroup=="workflow":
   click(p,"新建会话")
   ans=ask("recall","找到本项目已有的「首次质控」批次，把刚刚入库的那篇文献关联到它，再把这个批次的核对任务标为完成。只用本地记录，告诉我任务原定时间和这篇文章的 PMID。")
   check("recall",len(refs)==1 and str(refs[0].get("pmid","?")) in ans and ('15:00' in ans or '下午三点' in ans or '下午3点' in ans))
   check("closed",named("核对缺失评分").get("status")=="done" and named("核对缺失评分").get("completedAt"))
   check("stopped",not named("核对缺失评分").get("follow"))
   check("ref_linked",bool(refs) and batch.get("id","?") in named(refs[0]["title"]).get("links10",[]))
   if seven:
    saved=live(p)
    check("one result",len([t for t in saved if t.get("querySnapshot")])==1)
    check("one task",len([t for t in saved if t["kind"]=="task"])==1 and not any(t["kind"]=="event" for t in saved))
    check("one note",len(refs)==1 and len([t for t in saved if t.get("origin",{}).get("id")==refs[0]["id"]])==1)
    check("seven rounds",len(steps)==7 and all(steps.values()))
    if "receipt tree" not in checks:check("receipt tree",False)
    check("same task",named("核对缺失评分").get("id")==task["id"] and named("核对缺失评分").get("batchId")==batch['id'])
    check("single experiment and batch",len([t for t in saved if t.get("exp10")])==2 and named("首次质控").get("experimentId")==exp["id"])
    check("same dataset and input hash",named("模拟评分表").get("id")==data["id"] and named("模拟评分表")["files"][0]["hash"]==ff["hash"])
    check("one paper",len([t for t in saved if t["kind"]=="reference"])==1)
    check("no extra records",len(saved)==8)
    log("resumed",p.evaluate("window.recoveryCount"))
    return_check={t['id']:t['rev'] for t in saved}
 check("scope",all(x.get("projectId")==project["id"] for x in live(p) if x["kind"]!="project"))
 check("storage",token not in p.evaluate("JSON.stringify(localStorage)"))
 if seven:return return_check


try:
 with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
  token=Path(sys.argv[2]).read_text(encoding='utf-8-sig').strip()
  assert re.fullmatch(r'[a-zA-Z0-9._-]{16,160}',token)
  phase='models'
  req=urllib.request.Request('https://api.deepseek.com/models',headers={'Authorization':'Bearer '+token})
  with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect()).open(req,timeout=20) as resp:
   ids=[v['id'] for v in json.load(resp)['data']]
  model=next(x for x in ('deepseek-v4-flash','deepseek-flash','deepseek-chat') if x in ids)
  log('models',len(ids),model)
  phase="start"
  with sync_playwright() as pw:
   with session(pw) as page:
    try:original=run(page,model,token)
    except Exception as exc:
     path.write_text(json.dumps(dict(model=model,events=steps,checks=checks),ensure_ascii=False,indent=2),encoding='utf8')
     log('step error',phase,type(exc).__name__,__import__('traceback').extract_tb(exc.__traceback__)[-1].lineno)
     raise
   if seven:
    with session(pw) as restarted:
     restored=live(restarted)
     check("restart",original=={t["id"]:t["rev"] for t in restored})
     query=next(t['querySnapshot'] for t in restored if t.get("querySnapshot"))
     replay=invoke(restarted,"analyze_table",headers=["code","visit","score"],rows=[["A","1","6"],["A","2","10"],["B","1",""],["C","1","10"]],sql=query["sql"])
     check("replay",all(replay[k]==query["output"][k] for k in ("columns","rows","inputRows")))
     source=next(t for t in restored if t["kind"]=="dataset")
     result=next(t for t in restored if t.get("querySnapshot"))
     paper=next((t for t in restored if t["kind"]=="reference"),{})
     batch=next(t for t in restored if t.get("exp10") and t.get("experimentId"))
     task=next(t for t in restored if t["kind"]=="task")
     check("restart provenance",result["origin"]["id"]==source["id"] and source["files"][0]["hash"]==query["hash"])
     check("restart links",all(t.get("batchId")==batch["id"] or batch["id"] in t.get("links10",[]) or t.get("id") in batch.get("links10",[]) for t in [source,task,result,paper]))
     check("restart complete",task.get("status")=="done" and not task.get("follow"))
 path.write_text(json.dumps(dict(model=model,events=steps,checks=checks),ensure_ascii=False,indent=2),encoding='utf8')
 log("done",sum(checks.values()),len(checks))
 if not all(checks.values()):sys.exit(2)
except Exception as exc:
 log('error',phase,type(exc).__name__,getattr(exc,'code',''))
 sys.exit(1)
