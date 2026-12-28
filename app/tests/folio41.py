from native3 import *
from datetime import date,timedelta
def check(p,n):
 p.wait_for_timeout(480)
 p.screenshot(path=qa2/('folio-'+n+'.png'),scale='css')
def test(p):
 def d(n):return str(date.today()+timedelta(days=n))
 click(p,'智能工作台');send(p,'新建项目 影像队列随访；新建任务 核对随访表；新建任务 整理影像；新建任务 统计分析；新建任务 核对图注；新建任务 撰写初稿；新建任务 组内修订')
 commitPlan(p,7);click(p,'影像队列随访');click(p,'甘特图')
 click(p,'智能工作台')
 send(p,'；'.join('排期 '+t+' '+d(j)+' 至 '+d(j+k) for t,j,k in [('核对随访表',0,4),('整理影像',1,5),('统计分析',4,7),('核对图注',10,2),('撰写初稿',12,6),('组内修订',17,3)]))
 commitPlan(p,6)
 bar=p.locator('.durationBar').first;bar.wait_for()
 assert p.locator('.durationBar').count()==6
 print('PASS create six periods with agent')
 q=p.get_by_label('筛选当前列表');q.fill('图注')
 assert p.locator('.durationBar').count()==1
 assert q.evaluate("e=>getComputedStyle(e).boxShadow==='none' && getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'")
 check(p,'filter');click(p,'清空筛选')
 assert p.locator('.rowTabs').evaluate("e=>e.clientHeight>=e.scrollHeight && e.clientWidth>=e.scrollWidth") 
 p.wait_for_timeout(3350);check(p,'gantt')
 b=bar.bounding_box();unit=p.locator('.ganttTrack').first.bounding_box()['width']/28
 px=b['x']+b['width']/2;py=b['y']+10
 p.bring_to_front();p.wait_for_timeout(220)
 p.mouse.move(px,py);p.mouse.down();p.mouse.move(px+unit,py,steps=8);p.mouse.up()
 p.wait_for_timeout(700)
 def row():return next(x for x in live(p) if x['title']=='核对随访表')
 assert row()['date']==d(1) and row()['through']==d(5),row()
 p.locator('.durationBar').filter(has_text='待办').first.focus()
 p.keyboard.press('Shift+ArrowRight');p.wait_for_timeout(650)
 assert row()['through']==d(6),row()
 grip=bar.locator('.ganttResize').bounding_box()
 assert grip and grip['height']>20,grip
 px=grip['x']+grip['width']/2;py=grip['y']+grip['height']/2
 p.mouse.move(px,py);p.mouse.down();p.mouse.move(px+unit,py,steps=7);p.mouse.up()
 p.wait_for_timeout(650)
 assert row()['through']==d(7) and row()['date']==d(1),row()
 print('PASS Gantt pointer resize')
 print('PASS filter, no scrollbars, pointer drag, keyboard resize')
 click(p,'十二周');click(p,'记录');p.locator('.rowTabs').get_by_text('甘特图').click()
 p.locator('.ganttGroup').first.wait_for();check(p,'overall')
 click(p,'时间轴')
def readtest(p):
 pdf=fitz.open()
 for i in range(3):
  pg=pdf.new_page(width=530,height=710)
  pg.insert_text((45,56),'R E S E A R C H    /    0'+str(i+1),fontsize=10,color=(.34,.43,.49))
  pg.insert_text((45,101),['Research overview','Follow-up results','Limitations'][i],fontsize=25)
  pg.insert_text((45,144),'The paired observations were recorded across three visits.',fontsize=12)
  pg.insert_text((45,167),'Median follow-up was twelve months.' if i==1 else 'A synthetic cohort for testing the reading workspace.',fontsize=12)
  for j,y in enumerate([63,91,132,86,118,152]):
   pg.draw_rect(fitz.Rect(52+j*70,380-y,98+j*70,380),color=None,fill=(.55+j*.024,.67,.71))
  pg.insert_text((45,415),'Figure 1.  Distribution of visit counts in a synthetic sample.',fontsize=10)
 pdf.set_toc([[1,'Overview',1],[1,'Results',2],[1,'Limitations',3]])
 sendfile(p,'followup.pdf',pdf.tobytes())
 click(p,'阅读')
 p.locator('.paperSheet canvas:visible').first.wait_for()
 p.keyboard.press('Control+f');p.get_by_label('PDF 检索词').fill('Median');click(p,'查找')
 p.locator('.tocRow').first.wait_for();p.locator('.paperSheet[data-sheet="2"] .pdfInk i').first.wait_for();check(p,'search')
 click(p,'目录');click(p,'Limitations')
 p.locator('.paperSheet[data-sheet="3"] canvas:visible').wait_for()
 click(p,'Results');p.locator('.paperSheet[data-sheet="2"] canvas:visible').wait_for()
 click(p,'添加书签')
 p.locator('.paperText span').filter(has_text='Median').first.evaluate("""el=>{const r=new Range();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);el.dispatchEvent(new MouseEvent("mouseup",{bubbles:true}))}""")
 p.get_by_label('页批注').fill('核对中位随访时间');click(p,'高亮选段')
 p.locator('.pdfInk i').first.wait_for();check(p,'reader')
 click(p,'顺时针旋转');click(p,'整页');p.wait_for_timeout(500);p.locator('.paperSheet[data-sheet="2"] canvas:visible').wait_for()
 click(p,'连续阅读');p.wait_for_timeout(500)
 assert p.locator('.folioCanvas .paperSheet').count()==3
 p.keyboard.press('Escape');finish(p)
 origin=next(t for t in live(p) if t['kind']=='reference')
 assert len(origin['annotations'])==2
 print('PASS full text, outline, text selection, highlight, rotation, continuous, bookmark')
 def reopen():
  click(p,'智能工作台');send(p,'打开 followup.pdf');click(p,'阅读 · 2');p.locator('.pageMark button').first.click()
  p.locator('.paperSheet[data-sheet="2"] .pdfInk i').first.wait_for()
  p.locator('.folioBar').get_by_text('助手',exact=True).click()
 reopen();check(p,'assistant');click(p,'生成摘录笔记');p.locator('.diff3').first.wait_for();commitPlan(p,1)
 n=next(x for x in live(p) if '阅读笔记' in x['title'])
 assert n['origin']['page']==2 and n['origin']['hash']==origin['files'][0]['hash'] and 'Median' in n['body']
 click(p,'智能工作台');send(p,'打开 '+n['id']);click(p,'回到 PDF 第 2 页')
 p.locator('.paperSheet[data-sheet="2"] canvas:visible').wait_for()
 p.keyboard.press('Escape');p.keyboard.press('Escape')
 print('PASS evidence backlink to page')
 reopen();click(p,'汇总全文批注');commitPlan(p,1)
 assert any('核对中位随访时间' in x['body'] for x in live(p))
 reopen();click(p,'带入模型问答')
 assert 'Median' in p.locator('.agentInput textarea').input_value()
 print('PASS saved highlights and agent evidence note, digest, model handoff')
 sent=[]
 class Local(http.server.BaseHTTPRequestHandler):
  def do_POST(self):
   sent.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers()
   self.wfile.write(json.dumps({'choices':[{'message':{'content':'模型模拟答复，随访时间待核对'}}]}).encode())
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 try:
  p.keyboard.press('Escape')
  profile(p,'http://127.0.0.1:'+str(srv.server_port)+'/chat',plain=True)
  reopen();click(p,'带入模型问答');click(p,'发送');assert sent==[]
  click(p,'确认发送');click(p,'连同原文生成笔记')
  assert len(sent)==1 and 'Median' in str(sent[0])
  assert not any('模型模拟答复' in t['body'] for t in live(p))
  commitPlan(p,1)
  assert any('模型模拟答复' in t['body'] and 'Median' in t['body'] and t['origin']['page']==2 for t in live(p))
  print('PASS confirmed model note and source readback')
 finally:srv.shutdown()
 reopen();click(p,'创建复核任务');commitPlan(p,1)
 assert any(t['kind']=='task' and t.get('origin',{}).get('id')==origin['id'] for t in live(p))
 print('PASS PDF review task')
 click(p,'智能工作台');send(p,'读取 followup.pdf 第2页；检索PDF followup.pdf：Median')
 p.locator('.agentStep pre').nth(1).wait_for()
 assert 'Median' in p.locator('.agentStep pre').first.inner_text()
 print('PASS PDF page and full-text agent tools')
with sync_playwright() as pw:
 with session(pw) as p:
  try:
   if '--reader' not in sys.argv:test(p)
   readtest(p)
  except:
   check(p,'failure');raise

