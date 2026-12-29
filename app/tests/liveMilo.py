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
import uuid
timings={}
pilot="--pilot" in sys.argv
path=root.parent/"qa11"/("pilot14.json" if pilot else "milo14.json")
path.parent.mkdir(exist_ok=True)
def save():
 path.write_text(json.dumps(dict(model=model,events=steps,checks=checks,seconds=timings),ensure_ascii=False,indent=2),encoding="utf8")
def check(k,v):
 checks[k]=bool(v)
 log("PASS" if checks[k] else "FAIL",k)
def day(n):return str(date.today()+timedelta(days=n))
def bind(p,model,token):
 global phase
 p.set_default_timeout(10000)
 phase="connect"
 if not p.locator(".overview10").count() or not p.get_by_text("远帆随访",exact=True).count():
  click(p,"切换项目");click(p,"远帆随访");p.wait_for_timeout(340)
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
  for j in range(270):
   p.wait_for_timeout(450)
   if p.locator(".preview10:visible").count():
    assert addr.split('/chat')[0] in p.locator(".preview10").inner_text()
    click(p,"确认发送")
    p.wait_for_timeout(250)
    continue
   if p.locator(".review8:visible").count():
    if p.get_by_role("button",name="允许本次发送",exact=True).count():
     value=p.locator(".review8 pre").first.inner_text().strip()

     if not allow or not value.startswith("PubMed") or not re.fullmatch(r'PubMed\s+[a-zA-Z0-9_().,"*:\-\[\]\s]+',value):raise ValueError('unexpected service')
     click(p,"允许本次发送")
    elif  p.get_by_role("button",name="保存已完成部分",exact=True).count():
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
  timings[case]=round(time.monotonic()-start,1)
  check(case+" reply",p.locator(".turn").count()>n and bool(ans.strip()) and token not in ans)
  save()
  return ans
 return ask,named

def turn(p):
 click(p,"新建会话");p.wait_for_timeout(350)
def mem(p):
 return p.evaluate("k=>JSON.parse(localStorage[k]||'[]')",key)
def prefs(p):return [r for r in mem(p) if r.get("project")==pid and not r.get("day") and not r.get("target")]
def added(case,tool):return any(tool in e['tools'] and not e['failed'] for e in steps[case])
def plan(p,days,title):
 global phase
 phase=title
 click(p,"知微" if pilot else "Milo")
 click(p,days)
 start=time.monotonic()
 click(p,"生成计划")
 p.locator('.plan91 article,.dots91 [role=alert]').first.wait_for(timeout=125000)
 data=p.evaluate("k=>JSON.parse(localStorage[k]||'{}')",plan_key)
 timings[title]=round(time.monotonic()-start,1)
 log("plan",title,len(data.get('steps',[])),p.locator(".dots91").inner_text().replace(token,"--")[:220])
 visible={x['id'] for x in live(p) if x.get('projectId')==pid or x['id']==pid}
 check(title+" grounded",bool(data.get('steps')) and all(s['source'] in visible and day(0)<=s['date']<=day(30) for s in data.get('steps',[])))
 check(title+" horizon",data.get('horizon')==30)
 check(title+" future",any(s['date']>=day(8) for s in data.get('steps',[])))
 if not pilot:p.screenshot(path=root.parent/"qa11"/"milo-plan.png")
 p.keyboard.press("Escape");p.wait_for_timeout(380)
 return data
def run(pw):
 global phase,key,pid,plan_key
 with session(pw) as p:
  assert not live(p)
  ws=snapdata(p)['workspaceId']
  now=p.evaluate('new Date().toISOString()')
  def rec(k,t,**kw):return dict(id=str(uuid.uuid4()),kind=k,title=t,body="",rev=0,status="todo",createdAt=now,updatedAt=now,**kw)
  project=rec('project','远帆随访')
  pid=project['id']
  key="ros.six."+ws+".memory"
  plan_key="ros.six."+ws+".dots.plan."+pid
  exp=rec('experiment','随访一致性复核',projectId=pid,exp10=True,serial10=1,number10="EXP-001")
  batch=rec('experiment','第二轮核查',projectId=pid,experimentId=exp['id'],exp10=True,serial10=1,number10="B-001")
  task=rec('task','收齐评分字典',projectId=pid,experimentId=exp['id'],batchId=batch['id'],date=day(3),time='09:00')
  paper=rec('paper','随访方法初稿',projectId=pid)
  report=rec('task','展示随访一致性结果',projectId=pid,date=day(25),time="14:00",dueOn=day(25))
  invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=[project,exp,batch,task,paper,report])
  p.reload();p.wait_for_timeout(600)
  ask,named=bind(p,model,token)
  ask("remember","请记住我在这个项目里的习惯：每周五上午整理数据，组会摘要先写结论再列依据。只保存偏好。")
  check("memory saved",added("remember","memory_save") and "周五" in str(prefs(p)) and "结论" in str(prefs(p)))
  turn(p)
  a=ask("recall","还记得我习惯哪天整理数据吗？组会摘要我喜欢怎么写？")
  check("recall both","周五" in a or "星期五" in a)
  check("style","结论" in a and ("依据" in a or "证据" in a))
  ask("correct","数据整理以后改到周四下午，原来那条偏好帮我更新一下，组会习惯照旧。")
  current=str(prefs(p))
  check("in place",added("correct","memory_update") and "周四" in current and "周五" not in current and "结论" in current)
  turn(p)
  a=ask("follow",f"收齐评分字典这件事在等小岑回复。她说「{day(7)} 前发给你」。记下原话和承诺日期，从 {day(2)} 上午十点起每三天跟进一次，周末跳过。沿用原任务。")
  x=named("收齐评分字典")
  check("waiting",x.get("id")==task["id"] and x.get("status")=="waiting" and x.get("batchId")==batch['id'])
  check("contact field",x.get("waitingFor")=="小岑")
  check("cadence",x.get("cadence10")==3 and x.get("weekdays10") and x.get("contactTime")=="10:00" and x.get("follow")==day(2))
  check("commitment",x.get("dueOn")==day(7) and day(7) in str(x.get("contacts10")))
  if pilot:return
  original=plan(p,"一个月","monthly")
  check("no relative rationale",all(not re.search("明天|今天|后天|昨天|下周|本周",s["reason"]) for s in original.get("steps",[])))
  check("plan is advisory",len(live(p))==6)
  check("temporary",token not in p.evaluate("JSON.stringify(localStorage)"))
  before=prefs(p)
 with session(pw) as p:
  check("restart",ws==snapdata(p)['workspaceId'] and before==prefs(p))
  ask,named=bind(p,model,token)
  turn(p)
  a=ask("return","我刚回来，最近一周这个课题有什么进展？我现在习惯什么时候整理数据，评分字典在等谁？")
  check("after restart recall",("周四" in a or "星期四" in a) and "下午" in a and "小岑" in a)
  check("timeline tool",added("return","project_chronicle"))
  a=ask("roadmap","上次的一个月计划里有哪些还只是建议？挑一条说清楚，再看看真正约好的汇报时间。只读。")
  check("roadmap tool",added("roadmap","project_roadmap"))
  check("plan did not write",len(live(p))==6)
  ask("shift",f"她刚说要延后，承诺日期改成 {day(11)}。收齐评分字典的任务从 {day(8)} 下午三点起每两天跟进一次，还是跳过周末。保留之前的沟通记录。")
  x=named("收齐评分字典")
  check("new follow",x.get("id")==task["id"] and x.get("contactTime")=="15:00" and x.get("follow")==day(8) and x.get("cadence10")==2 and x.get("weekdays10") and x.get("dueOn")==day(11))
  check("contact retained",x.get("waitingFor")=="小岑")
  check("contact history",len(x.get("contacts10",[]))>=2)
  click(p,"Milo");p.locator(".changed92").first.wait_for(timeout=6000)
  check("stale on change",bool(p.locator(".changed92").count()))
  p.keyboard.press("Escape");p.wait_for_timeout(350)
  turn(p)
  a=ask("confirm","我上次改过安排了。下次应该在几点联系谁，隔几天一次？对方最新承诺是哪一天？")
  check("new agreement",("15:00" in a or "下午三点" in a or "下午3点" in a) and "小岑" in a and ("两天" in a or "2 天" in a or "2天" in a or "二天" in a))
  check("latest deadline",day(11) in a or (str((date.today()+timedelta(days=11)).day)+"日") in a.replace(" ",""))
  a=ask("done","小岑的字典收到了。把原任务标为完成，停止后续跟进。")
  x=named("收齐评分字典")
  check("stop",x.get("id")==task["id"] and x.get("status")=="done" and not x.get("follow"))
  turn(p)
  a=ask("review","帮我看看这周进度，字典还需要催吗？下一步先做什么比较合适？别改动记录。")
  check("closed answer",("不用" in a or "不必" in a or "无需" in a or "不需要" in a or "不再" in a or "不用再" in a) and "字典" in a)
  check("no duplicates",len(live(p))==6 and len([x for x in live(p) if x["kind"]=="task"])==2 and not any(m.get("day") for m in mem(p)))
  check("temporary again",token not in p.evaluate("JSON.stringify(localStorage)"))
 with session(pw) as p:
  check("final restart",any(x['id']==task['id'] and x.get('status')=="done" and not x.get('follow') for x in live(p)) and before==prefs(p))
try:
 with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
  token=Path(sys.argv[1]).read_text(encoding='utf-8-sig').strip()
  assert re.fullmatch(r'[a-zA-Z0-9._-]{16,160}',token)
  phase='models'
  req=urllib.request.Request('https://api.deepseek.com/models',headers={'Authorization':'Bearer '+token})
  with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect()).open(req,timeout=20) as resp:
   ids=[v['id'] for v in json.load(resp)['data']]
  model=next(x for x in ('deepseek-v4-flash','deepseek-flash','deepseek-chat') if x in ids)
  log('models',len(ids),model)
  phase='start'
  with sync_playwright() as pw:run(pw)
 save()
 log("done",sum(checks.values()),len(checks))
 if not all(checks.values()):sys.exit(2)
except Exception as exc:
 log('error',phase,type(exc).__name__,getattr(exc,'code',''))
 sys.exit(1)
