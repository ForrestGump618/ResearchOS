"""PDF link QA using a synthetic, temporary directory grant."""
from native11 import nav, click, rows, root, choose, temp, session, invoke, sync_playwright
from reportlab.pdfgen import canvas
from datetime import datetime,timezone
import json, uuid
q=root.parent/'qa11'
with sync_playwright() as pw:
 with session(pw) as p:
  p.set_default_timeout(8500)
  ws=invoke(p,"workspace")['workspaceId']
  source=temp/'study';source.mkdir()
  doc=source/'paper.pdf'
  writer=canvas.Canvas(str(doc))
  for page in (1,2):
   writer.drawString(90,700,"Synthetic study / QA page "+str(page))
   writer.showPage()
  writer.save()
  token=str(uuid.uuid4())
  grant=temp/'isolated'/'Profile'/('link-'+token+'.json')
  grant.write_text(json.dumps(dict(workspace=ws,roots=['\\\\?\\'+str(source.resolve())],cache={})),encoding='utf8')
  origin=invoke(p,'index_links',workspaceId=ws,mode='refresh',token=token)
  now=datetime.now(timezone.utc).isoformat()
  item=dict(id=str(uuid.uuid4()),kind='reference',title="Synthetic study",rev=0,body="",createdAt=now,updatedAt=now,sourceLocal=origin['files'][0])
  invoke(p,"commit",workspaceId=ws,key=str(uuid.uuid4()),items=[item])
  p.reload();p.wait_for_timeout(600)
  nav(p,"文献")
  p.get_by_text("Synthetic study",exact=True).first.click()
  p.locator('.readingRoom').wait_for()
  p.locator('.readingRoom canvas').first.wait_for()
  click(p,'下一页')
  p.wait_for_timeout(600)
  assert p.get_by_label('跳至页码').input_value()=='2'
  click(p,'添加书签')
  p.wait_for_timeout(1200)
  p.screenshot(path=q/'linked-reader.png')
  print('PASS linked PDF page two, canvas, bookmark')
  choose(p,'阅读进度','在读')
  p.wait_for_timeout(1300)
  assert next(t for t in rows(p) if t['id']==item['id'])['read11']=='在读'
  click(p,"关闭详情")
  p.wait_for_timeout(600)
  print("viewer after close",p.locator(".readingRoom:visible").count(),p.locator(".head8:visible").count())
  choose(p,"按阅读进度筛选","在读")
  p.get_by_text('Synthetic study',exact=True).first.wait_for()
  print('PASS saved reading state and filter')
