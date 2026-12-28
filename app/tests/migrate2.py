"""Smoke test interchange with archived 0.5.0 build, isolated record copies only."""
import native as n
from native import *
import uuid
os.environ['PLAYWRIGHT_BROWSERS_PATH']=str(Path.home()/'AppData/Local/ms-playwright')
new=qa.parent/'qa6/installer/research-os.exe'
old=qa.parent/'qa5/ResearchOS.exe'
def select(exe):
 shutil.copy2(exe,app)
 print('build',exe.name)
with sync_playwright() as pw:
 select(old)
 with session(pw) as p:
  assert not invoke(p,'workspace')['items']
  click(p,'新建项目');title(p,'旧版项目');finish(p,'创建项目')
  p.wait_for_timeout(350)
  v=invoke(p,'workspace')
  assert len(v['items'])==1
  x=v['items'][0]
  import datetime
  prior=dict(id=str(uuid.uuid4()),kind="experiment",projectId=x["id"],rev=0,title="历史任务",body="原始正文",status="todo",createdAt=x["createdAt"],updatedAt=x["updatedAt"],plan={"hours":48,"resources":[{"id":"first","category":"其他","name":"历史资产"}]})
  invoke(p,"commit",workspaceId=v["workspaceId"],items=[prior],key=str(uuid.uuid4()))
 backup=temp/'before'
 shutil.copytree(temp/'isolated/Workspace',backup)
 select(new)
 with session(pw) as p:
  assert x['id'] in [t['id'] for t in invoke(p,'workspace')['items']]
  click(p,"全局搜索")
  p.locator('[data-command]').fill("历史任务")
  p.locator('.capture button.cmdRow',has_text="原始正文").click()
  assert p.get_by_label("正文",exact=True).inner_text()=="原始正文"
  p.get_by_label('正文',exact=True).fill("原始正文与补充")
  finish(p,"保存")
  r=next(i for i in invoke(p,'workspace')['items'] if i['id']==prior['id'])
  assert r['kind']=='task' and r['plan']==prior["plan"] and r['rev']==2 and r['projectId']==x['id']
  print("PASS legacy experiment to task stable ID, plan, project, new rev")
  click(p,'新建')
  q=p.locator('[data-command]')
  q.fill('明天下午三点组会，提前半小时提醒我')
  q.evaluate("""el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true}))""")
  assert len(invoke(p,'workspace')['items'])==2
  q.press('Enter')
  p.locator('.capture').wait_for(state='detached')
  assert len(invoke(p,'workspace')['items'])==3
  print('PASS app to app 0.5.0 -> 0.6.0 + synthetic IME')
  p.locator('.clockTile').first.click()
  p.get_by_label('正文',exact=True).first.fill('明天下午三点组会，提前半小时提醒我')
  finish(p,'保存')
  assert len(invoke(p,'workspace')['items'])==3
  click(p,'资产库')
  p.locator('input[type=file]').first.set_input_files({'name':'input.csv','mimeType':'text/csv','buffer':b'id,col1\n0001,0\n0002,NA\n0003,'})
  p.locator('.sheet').wait_for()
  assert len(invoke(p,'workspace')['items'])==3
  click(p,'带入独立分析')
  p.locator('.dl-choice').first.click()
  p.get_by_text('映射与质控',exact=True).first.wait_for()
  print('PASS file preview without creating a dataset, handoff to analysis')
 select(old)
 with session(pw) as p:
  items=invoke(p,'workspace')['items']
  assert len(items)==4
  assert next(t for t in items if t['kind']=='meeting')['lead']==30
  print('PASS 0.5.0 reopened 0.6.0 data')
 (temp/'isolated/Workspace').rename(temp/'after')
 shutil.copytree(backup,temp/'isolated/Workspace')
 with session(pw) as p:
  assert {t['id'] for t in invoke(p,'workspace')['items']}=={x['id'],prior['id']}
  print('PASS rollback using prior copy')
