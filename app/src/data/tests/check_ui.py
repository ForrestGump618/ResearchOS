import subprocess, os, pathlib, json, re
from playwright.sync_api import sync_playwright, expect
client=r"""
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {DataLab} from './src/data/index.tsx';
/* workspace-css */
import {ResourceTable} from './src/ResourceTable.tsx';
import {Derived8} from './src/data/Derived8.tsx';
import {readSheet, emptyPlan} from './src/data/engine.ts';
import {makeItem} from './src/model.ts';
const files=new Map();
window.__TAURI_INTERNALS__={invoke:async (cmd,args)=>{
  if(cmd==='store_file'){files.set('hash',args.data);return {name:args.name,hash:'hash',size:100}}
  if(cmd==='read_file')return files.get('hash')
  if(cmd==='export_text'){window.output=args;return 'out'}
  throw Error(cmd)
}};
function Surface({children}){
 document.documentElement.dataset.tone="雾白"
 return <div className="shell os8 v10" style={{height:'100%',width:'100%',display:'block',padding:0}}>
   <div className="work8" style={{height:'100%',display:'block'}}>
    <div className="center8 stack8" style={{height:'100%'}}>
     <div className="glass stretch labSurface">{children}</div>
    </div>
   </div>
 </div>
}
function Harness(){
 const [items,setItems]=useState([{...makeItem("dataset","测试"),id:"input"}])
 const [id,open]=useState("input")
 async function save(xs,m){setItems(items=>[...items.filter(x=>!xs.some(y=>x.id===y.id)),...xs.map(x=>({...x,rev:x.rev+1}))]);}
 return <Surface><DataLab item={items.find(x=>x.id===id)} items={items} save={save} open={x=>open(x.id)} /></Surface>
}
const root=createRoot(document.getElementById('root'))
root.render(<Harness/>)
window.loadTable = (external=false) => {
 const example={...makeItem("run","跨站点数据源队列比较与结局回归分析".repeat(4)),run:{
   dataset:{rev:3},summary:{used:6,total:7,comparison:{blocked:'批次完全混杂'}}}}
 const delivered={...makeItem("external","交付结果","project"),id:"shipment",trace:{
   origin:"用户上传",status:"已登记",replay:"未独立复算",review:"待科研审核"}}
 window.addEventListener("ros:studio",e=>{window.studioEvent=e.detail},{once:true})
 root.render(<div className="shell os8"><div className="data8">
   <ResourceTable a={{projects:[],open:t=>{window.opened=t.id}}} rows={[external?delivered:example]} local={true}/>
 </div></div>)
}
window.loadSource = () => {
 const source={name:"study.csv",hash:"hash",size:150}
 files.set("hash", btoa("id,g,y,batch\nP1,A,10,X\nP2,A,11,X\nP3,A,12,X\nP4,B,30,X\nP5,B,31,X\nP6,B,32,X\nP7,B,-1000,X"))
 const saved={...makeItem("dataset","继承测试"),rev:2,files:[source],
   lab:{source,layer:"清洗表",expected:"P1\nP7",plan:{...emptyPlan,id:0,value:2,group:1,batch:3,
     design:"independent",test:true,unit:"%",excluded:{8:"错录"}}}}
 const current=makeItem("analysis","另作分析")
 root.render(<Surface><DataLab item={current} items={[saved,current]} save={async xs=>{window.saved=xs}} open={()=>{}} /></Surface>)
}
window.loadDerived = () => {
 const sheet=readSheet(new TextEncoder().encode("x,y\n10,20"),"study.csv")
 root.render(<Surface><Derived8 source={makeItem("dataset","求和")} hash="input" sheet={sheet}
   save={async xs=>{window.derived=xs[0]; window.derivedCSV=atob(files.get("hash"))}} open={()=>{}} close={()=>{}}/></Surface>)
}
"""
# Match the real cascade so the desktop shell cannot silently override chart geometry or controls.
styles=re.findall(r"""^import\s+["']([^"']+\.css)["']""",pathlib.Path("src/main.tsx").read_text(encoding="utf-8"),re.M)
client=client.replace("/* workspace-css */","\n".join("import "+json.dumps(s.replace('./','./src/',1) if s.startswith('./') else s)+";" for s in styles))
bundler=r"""
require('esbuild').build({stdin:{contents:require('fs').readFileSync(0,'utf8'),resolveDir:process.cwd(),loader:'jsx'},jsx:'automatic',outdir:'unused',bundle:true,write:false}).then(res=>console.log(JSON.stringify(Object.fromEntries(res.outputFiles.map(x=>[x.path.endsWith('.js')?'js':'css',x.text])))))
"""
bundle=json.loads(subprocess.run(['node','-e',bundler],input=client.encode(),stdout=subprocess.PIPE,check=True).stdout)
html='''<!DOCTYPE html><html lang="zh"><head><meta charset=utf-8><link rel="stylesheet" href="/css"><style>#root{height:100vh;max-width:100vw}</style></head><body><div id="root"></div><script src="/js"></script></body></html>'''
bundle['']=html
def send(r):
 name=r.request.url.rsplit('/',1)[-1]
 r.fulfill(body=bundle.get(name,''),content_type={'css':'text/css','js':'application/javascript'}.get(name,'text/html')+'; charset=utf-8')
with sync_playwright() as p:
 os.environ['PLAYWRIGHT_BROWSERS_PATH']=os.path.join(os.environ.get("USERPROFILE",''),'AppData/Local/ms-playwright')
 kwargs={}
 exes=list(pathlib.Path(os.environ['PLAYWRIGHT_BROWSERS_PATH']).glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
 if exes: kwargs['executable_path']=str(sorted(exes)[-1])
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':1100,'height':780})
 page.route("**/*",send)
 errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 page.set_default_timeout(4000)
 page.goto('http://localhost/')
 def button(s):
  return page.get_by_role('button',name=s,exact=True)
 def capture(name):
  if os.environ.get('RO_DATA_QA_IMAGE'):
   page.screenshot(path=str(pathlib.Path(os.environ['RO_DATA_QA_IMAGE'])/(name+".png")))
 try:
  page.locator('input[type=file]').set_input_files(dict(name='synthetic.csv',mimeType='text/csv',buffer=b'id,g,measurement,batch\nA,X,1,p\nA,X,3,p\nB,Y,4,q\nC,X,ND,p\nD,X,0,p\n'))
  for idx,col in enumerate(['measurement','id','g','batch']):
   page.locator('.dl-settings [role=combobox]').nth(idx).click()
   page.get_by_role('option').filter(has_text=col).first.click()
  page.locator('.dl-settings input').fill("mL")
  selector=page.get_by_role('combobox',name='数值列',exact=True)
  expect(selector).to_have_text("3 · measurement")
  assert selector.bounding_box()['height']>=30
  selector.press("Enter")
  expect(page.get_by_role('listbox')).to_be_visible()
  page.keyboard.press('Escape')
  expect(selector).to_be_focused()
  opt=page.locator('.testOpt input[type=checkbox]').first
  assert opt.evaluate("e=>getComputedStyle(e).appearance==='none' && e.closest('label').offsetHeight>=28")
  opt.press('Space')
  expect(opt).to_be_checked()
  expect(page.get_by_role('combobox',name='参照组')).to_be_visible()
  opt.press('Space')
  expect(opt).not_to_be_checked()
  def flat():
   styles=page.locator('.labSurface, .dl-block, .dl-top, .estimate, .dl-tabs').evaluate_all("""els=>els.map(e=>{const s=getComputedStyle(e);return [e.className,s.boxShadow,s.borderRadius,s.backgroundColor]})""")
   assert len(styles)>2 and all(row[1]=='none' and row[2]=='0px' and row[3]=='rgba(0, 0, 0, 0)' for row in styles),styles
   assert page.locator('.dl-lab').evaluate('e=>e.scrollWidth<=e.clientWidth')
  flat()
  assert page.locator('.dl-settings input').bounding_box()['height']==selector.bounding_box()['height']
  assert button("运行并冻结").evaluate("e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'")
  capture("controls")
  page.set_viewport_size({'width':450,'height':780})
  flat()
  capture("controls450")
  page.set_viewport_size({'width':1100,'height':780})
  expect(page.get_by_text('分组与批次完全混杂',exact=False)).to_be_visible()
  button('排除').nth(3).click()
  page.get_by_label('排除原行',exact=False).fill('mistake')
  button('确认排除').click()
  button('匹配检查').click()
  page.locator('.dl-pair textarea').fill('A\nB\nC\nD\nE')
  expect(page.get_by_text('已到 4 / 5',exact=True)).to_be_visible()
  expect(page.get_by_text('纳入 2 / 5',exact=True)).to_be_visible()
  button('关闭匹配检查').click()
  button('保存版本').click()
  expect(button('保存版本')).to_be_disabled()
  button('运行并冻结').click()
  expect(button('本机复算')).to_be_enabled()
  source_info=page.get_by_text('来源与运行信息',exact=True)
  version=page.get_by_text('算法版本',exact=False)
  expect(version).not_to_be_visible()
  source_info.click()
  expect(version).to_be_visible()
  source_info.click()
  method=page.get_by_text('仅描述统计 · 统计口径',exact=True)
  method.click()
  expect(page.get_by_text('样本标准差在少于两项时留空',exact=False)).to_be_visible()
  method.click()
  expect(page.get_by_text('分组与批次完全混杂',exact=False)).to_be_visible()
  page.locator('.dl-lab').evaluate('e=>e.scrollTop=0')
  for width in (450,740,1024,1440):
   page.set_viewport_size({'width':width,'height':780})
   box=page.locator('.dl-graph > svg').bounding_box()
   flat()
   if width==450:
    assert page.locator('.dl-graph').evaluate("e=>e.scrollWidth>e.clientWidth && getComputedStyle(e).overflowX==='auto'")
   assert box and box['height']>220 and abs(box['width']/box['height']-755/242)<0.002,box
   swatches=page.locator('.dl-palette button').evaluate_all('els=>els.map(e=>[e.offsetWidth,e.offsetHeight])')
   assert len(swatches)==4 and all(min(s)>=24 for s in swatches),swatches
   print('chart',width,round(box['width'],2),round(box['height'],2),'swatch',swatches[0])
   capture("chart"+str(width))
  button('图色深灰').click()
  expect(page.get_by_text('图色 · 深灰',exact=True)).to_be_visible()
  point=page.get_by_role('button',name='X · A · 2，查看贡献行')
  point.click()
  expect(page.get_by_text('贡献行 · 2 行',exact=True)).to_be_visible()
  rows=page.locator('tbody tr td:first-child')
  assert rows.all_text_contents()==['2','3']
  button('返回结果').click()
  point.focus()
  point.press('Enter')
  expect(page.get_by_text('贡献行 · 2 行',exact=True)).to_be_visible()
  assert rows.all_text_contents()==['2','3']
  button('返回结果').click()
  page.locator('.dl-stats').get_by_role('button',name='X',exact=True).click()
  expect(page.get_by_text('贡献行 · 2 行',exact=True)).to_be_visible()
  assert rows.all_text_contents()==['2','3']
  button('返回结果').click()
  button('本页 SVG').click()
  button('保存到本机').click()
  out=page.evaluate("window.output.text")
  assert '<svg' in out and 'X · A' not in out and 'tabindex' not in out
  button('汇总 CSV').click()
  button('保存到本机').click()
  out=page.evaluate("window.output.text")
  assert 'mL' in out and 'mistake' not in out
  button('本机复算').click()
  expect(page.get_by_text('本机复算与原结果一致',exact=True)).to_be_visible()
  button('回到数据集').click()
  button('共 2 次运行').click()
  expect(page.locator('.dl-choice').filter(has_text='运行 2')).to_be_enabled()
  button('共 2 次运行').click()
  button('恢复').click()
  expect(button('确认重新纳入')).to_be_disabled()
  page.get_by_placeholder('重新纳入依据').fill('原始值已确认')
  button('确认重新纳入').click()
  expect(page.get_by_text('重新纳入记录 · 1 次',exact=True)).to_be_visible()
  page.set_viewport_size({'width':900,'height':620})
  assert page.locator('.dl-lab').evaluate('e=>e.scrollWidth<=e.clientWidth')
  page.evaluate("window.loadSource()")
  page.locator('.dl-choice').filter(has_text='继承测试').click()
  expect(page.get_by_text('纳入 6 / 7 行',exact=True)).to_be_visible()
  expect(page.locator('.confidence strong')).to_have_text('20')
  flat()
  button('匹配检查').click()
  expect(page.locator('.dl-pair textarea')).to_have_value('P1\nP7')
  button('运行并冻结').click()
  page.wait_for_function('window.saved?.length === 2')
  assert page.evaluate('window.saved[1].run.plan.excluded[8]')=='错录'
  assert page.evaluate('window.saved[1].run.dataset.rev')==2
  page.evaluate('window.loadDerived()')
  button('计算列').click()
  capture("formula")
  page.get_by_placeholder('新列名').fill('total')
  page.locator('select').nth(1).select_option('+')
  button('生成').click()
  expect(page.get_by_label('total 第2行')).to_have_value("30")
  page.get_by_label('x 第2行').fill('40')
  expect(page.get_by_label('total 第2行')).to_have_value("60")
  assert page.get_by_label('total 第2行').get_attribute('readonly') is not None
  expect(button('另存数据集')).to_be_disabled()
  page.get_by_placeholder('填写本次修改依据').fill('原始记录复核')
  button('另存数据集').click()
  page.wait_for_function('!!window.derived')
  assert '"40","20","60"' in page.evaluate('window.derivedCSV')
  assert page.evaluate('window.derived.derivation.changes[0].before')=='10'
  page.evaluate('window.loadTable()')
  status=page.locator('.compactResourceStatus')
  page.locator('.grid7').wait_for()
  for width in (285,350,490,700):
   page.locator('.grid7').evaluate('(el, w)=>el.style.width=w+"px"',width)
   if width<520:
    expect(status).to_be_visible()
    expect(status).to_have_text('输入 v3 · 已冻结 · 推断暂停')
    assert status.evaluate('e=>e.scrollWidth<=e.clientWidth && e.scrollHeight<=e.clientHeight')
   else:
    expect(status).not_to_be_visible()
    expect(page.locator('.dataRow7 > div:nth-child(5)')).to_be_visible()
   assert page.locator('.grid7').evaluate('e=>e.scrollWidth<=e.clientWidth')
   print('status',width,'visible',status.is_visible())
  page.locator('.resourceName7').click()
  assert page.evaluate('!!window.opened && !window.studioEvent')
  page.evaluate('window.loadTable(true)')
  button('交付结果').click()
  assert page.evaluate('window.studioEvent')==dict(mode="history",pid="project",itemId="shipment")
  assert not errors,errors
  print('PASS data workbench Chromium with in-memory IPC: import, QC, exclusions, roster, freeze, trace, export, replay, reuse, formulas and narrow status rows')
 except Exception:
  capture("error")
  print(errors, page.locator('body').inner_text()[:2000])
  raise
 finally:
  browser.close()
