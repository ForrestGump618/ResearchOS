"""No existing workspace, keys or project files are used by this test."""
from native import *
import uuid,hashlib
from playwright.sync_api import expect
q=root.parent/'qa11'
q.mkdir(exist_ok=True)
def create(p,name):
 p.get_by_label("名称",exact=True).fill(name)
 p.locator("form.new8 button[type=submit]").click()
 p.locator("form.new8").wait_for(state="detached")
def nav(p,name):
 p.locator(".side10").get_by_role('button',name=name,exact=True).first.click()
def rows(p):
 return invoke(p,"workspace")["items"]
def choose(p,name,value):
 p.get_by_role("combobox",name=name,exact=True).click()
 p.get_by_role("option",name=value,exact=True).first.click()
def snap10(p,name):
 p.wait_for_timeout(180)
 p.screenshot(path=q/('native-'+name+'.png'))
def run10():
 with sync_playwright() as pw:
  with session(pw) as p:
   p.set_default_timeout(8000)
   click(p,"新建");p.locator(".create10").get_by_text("项目",exact=True).click();create(p,"随访资料复核")
   p.locator('.overview10').wait_for()
   p.locator(".sideLabel10").hover();click(p,"管理分类")
   p.get_by_placeholder("分类名称").fill("统计底稿")
   click(p,"保存分类")
   p.locator('.side10').get_by_text('统计底稿',exact=True).wait_for()
   p.keyboard.press("Escape")
   nav(p,"实验")
   click(p,"新建实验");create(p,"一致性复核")
   p.get_by_label("实验文件夹",exact=True).fill("质量管理/随访")
   p.get_by_label("实验文件夹",exact=True).blur()
   p.wait_for_timeout(1100)
   assert any(t.get("folder11")=="质量管理/随访" for t in rows(p))
   click(p,"新建批次");create(p,"第一次复核")
   p.locator(".detail10 .tabs10").get_by_text("实验记录",exact=True).click()
   p.get_by_label("实验记录",exact=True).fill("模拟表 A 有 4 行")
   p.wait_for_timeout(1250)
   p.locator(".detail10 .tabs10").get_by_text("总览",exact=True).click()
   click(p,"添加任务");create(p,"询问数据字典")
   p.get_by_label("文档标题",exact=True).wait_for()
   choose(p,"任务状态","等待结果")
   p.get_by_placeholder("联系人",exact=True).fill("资料管理员")
   p.get_by_placeholder("等什么结果").fill("字段说明")
   choose(p,"提醒间隔","每 3 天")
   click(p,"跳过周末")
   p.get_by_placeholder("粘贴对方回复或记录进展").fill("明天给你")
   click(p,"记下回复");p.wait_for_timeout(1250)
   snap10(p,'wait')
   assert any(t.get("cadence10")==3 and t["status"]=="waiting" for t in rows(p))
   click(p,"收到结果")
   p.wait_for_timeout(1350)
   click(p,"关闭详情")
   click(p,"实验数据")
   p.locator(".detail10 input[type=file]").first.set_input_files({"name":"fields.csv","mimeType":"text/csv","buffer":b"code,value\nA,1\nB,2\n"})
   p.locator(".detail10").get_by_text("fields.csv",exact=True).wait_for()
   snap10(p,"batch")
   allrows=rows(p)
   project=next(t for t in allrows if t['kind']=='project')
   task=next(t for t in allrows if t['kind']=='task')
   batch=next(t for t in allrows if t['title']=='第一次复核')
   exp=next(t for t in allrows if t['title']=='一致性复核')
   assert batch['body']=='模拟表 A 有 4 行' and batch['experimentId']==exp['id']
   assert task['batchId']==batch['id'] and task['status']=='done' and task['completedAt'] and not task.get('follow') and task['contacts10'][0]['text']=='明天给你'
   ref=next(t for t in allrows if t['kind']=='sourcefile')
   assert ref['links10']==[batch['id']] and ref['files'][0]['hash']==hashlib.sha256(b"code,value\nA,1\nB,2\n").hexdigest()
   print('PASS category, experiment, batch, task, follow log and managed file')
   nav(p,"数据")
   p.locator(".fileName10").get_by_text("fields.csv").wait_for()
   click(p,'日程与任务')
   p.locator(".quick10 input").first.fill("今天 15:20 复查归档 #复查")
   p.locator(".quick10 input").first.press("Enter")
   p.locator(".taskTitle10").get_by_text("复查归档",exact=True).wait_for()
   click(p,'看板')
   p.locator(".board10 .task10").first.drag_to(p.locator(".board10 section").nth(1))
   p.wait_for_timeout(700)
   assert any(t['title']=='复查归档' and t['status']=='waiting' and t['time']=='15:20' for t in rows(p))
   snap10(p,'board')
   click(p,'日历');p.locator('.calendar').wait_for()
   click(p,'时间线');p.locator('.tm8').wait_for()
   p.keyboard.press("Control+Shift+n")
   p.get_by_placeholder("记下一个想法…").fill("补查字典的字段名")
   click(p,"保存随手记")
   p.locator(".record10").get_by_text("补查字典的字段名").wait_for()
   nav(p,"文献");click(p,"阅读笔记")
   p.locator(".head8 .localAdd92").click()
   create(p,"综述摘录")
   p.get_by_label("文档标题",exact=True).wait_for()
   rich=p.locator(".ProseMirror").first
   rich.click();p.keyboard.type("1. first");p.keyboard.press("Enter");p.keyboard.type("second");p.keyboard.press("Tab");p.wait_for_timeout(200)
   assert rich.locator("ol li ol li").count()==1,rich.inner_html()[:200]
   p.keyboard.press("Shift+Tab");p.wait_for_timeout(1200)
   assert rich.locator("ol>li").count()==2
   click(p,"关闭详情")
   assert any(t["kind"]=="note" and t.get("reading10") and "first" in t["body"] for t in rows(p))
   print("PASS task drag, calendar, timeline, inbox, reading note, nested ordered list")
   nav(p,"会议与汇报")
   p.locator(".toolbar10").get_by_role("button",name="新建会议与汇报").click()
   create(p,"复核组会")
   click(p,"腾讯会议")
   p.get_by_label("粘贴腾讯会议邀请").fill("模拟会议号 123 456 789 https://meeting.tencent.com/dm/QAfixture")
   click(p,"关联邀请")
   p.get_by_role("button",name="入会",exact=True).wait_for()
   snap10(p,"meeting")
   assert any(t.get("tencent11",{}).get("code")=="123456789" for t in rows(p))
   print("PASS meeting invite, folder")
   ws=invoke(p,"workspace")['workspaceId']
   source=temp/"index";source.mkdir()
   file=source/"original.csv";file.write_bytes(b"v\n1\n")
   token=str(uuid.uuid4())
   path=temp/'isolated'/'Profile'/('link-'+token+'.json')
   path.write_text(json.dumps(dict(workspace=ws,roots=['\\\\?\\'+str(source.resolve())],cache={})),encoding='utf8')
   origin=invoke(p,"index_links",workspaceId=ws,mode="refresh",token=token)
   assert origin['files'][0]['hash']==hashlib.sha256(file.read_bytes()).hexdigest()
   file.rename(source/'renamed.csv')
   origin2=invoke(p,"index_links",workspaceId=ws,mode="refresh",token=token)
   assert len(origin2["missing"])==1 and origin2["files"][0]['name']=='renamed.csv'
   import base64
   f=origin2["files"][0]
   def original(mode,f):
    return base64.b64decode(invoke(p,'view_link',workspaceId=ws,token=token,path=f["path"],hash=f["hash"],mode=mode))
   assert original('table',f)==b"v\n1\n"
   (source/'renamed.csv').write_bytes(b"v\n2\n")
   try:original('table',f)
   except Exception:pass
   else:raise AssertionError("stale table")
   from reportlab.pdfgen import canvas
   pdf=source/'paper.pdf'
   c=canvas.Canvas(str(pdf));c.drawString(100,610,'Study QA 11');c.showPage();c.save()
   scan=invoke(p,'index_links',workspaceId=ws,mode='refresh',token=token)
   doc=next(x for x in scan["files"] if x["name"]=="paper.pdf")
   assert original('pdf',doc)==pdf.read_bytes()
   if "--meeting11" in sys.argv:
    assert invoke(p,"meeting11",request={"op":"status"})=={"connected":False}
    print('PASS Tencent Meeting official offline auth status')
   print("PASS verified CSV and PDF, changed source blocked")
   print("PASS native directory re-index with a synthetic local grant")
  with session(pw) as p:
   data=rows(p)
   assert any(t.get("tencent11",{}).get("code")=="123456789" for t in data)
   assert any(t.get('batchId')==batch['id'] and t.get('completedAt') and t['status']=='done' for t in data)
   assert any(t['id']==ref['id'] and t['links10']==[batch['id']] for t in data)
   nav(p,'切换项目');click(p,'随访资料复核');nav(p,"实验")
   p.locator('.catalog10').get_by_text("一致性复核",exact=True).click()
   p.locator('.detail10').get_by_text("第一次复核",exact=True).wait_for()
   snap10(p,'restart')
   print("PASS restart and retained links")
if __name__=="__main__":run10()
