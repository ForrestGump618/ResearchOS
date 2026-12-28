import subprocess, os, pathlib, json
from playwright.sync_api import sync_playwright, expect
client=r"""
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Select} from './src/Select.tsx';
import {Modal,Pop} from './src/ui.tsx';
import './src/style.css';
function Harness(){
 const [item,setItem]=useState(0)
 const [group,setGroup]=useState('')
 const [closed,close]=useState(false)
 if(closed)return <p>done</p>
 return <Modal label="testing" onClose={()=>close(true)}>
  <label>列名<Select value={item} onChange={e=>setItem(+e.currentTarget.value)}>
    {Array.from({length:26},(_,i)=><option key={i} value={i} disabled={i===1}>{i===24?'测试字段':('选项 '+i)}</option>)}
  </Select></label>
  <Select value={group} aria-label="证据方向" onChange={e=>setGroup(e.target.value)}>
    <option value="">无</option>
    <optgroup label="方向"><option disabled value="x">失效</option><option value="1">支持</option><option value="2">反例</option></optgroup>
  </Select>
  <output>{item}/{group}</output>
  <Pop title="筛选" button="筛选">{()=> <label>项目<Select value={item} onChange={e=>setItem(+e.target.value)}>{Array.from({length:15},(_,i)=><option key={i} value={i}>编号 {i}</option>)}</Select></label>}</Pop>
  <div style={{position:'fixed',bottom:1,right:1}}>
    <Select aria-label="边缘" defaultValue="0">
      {Array.from({length:10},(_,i)=><option key={i} value={i}>项目名称测试内容 {i}</option>)}
    </Select>
  </div>
 </Modal>
}
createRoot(document.getElementById('root')).render(<Harness/>)
"""
bundler=r"""
require('esbuild').build({stdin:{contents:require('fs').readFileSync(0,'utf8'),resolveDir:process.cwd(),loader:'jsx'},jsx:'automatic',outdir:'unused',bundle:true,write:false}).then(res=>console.log(JSON.stringify(Object.fromEntries(res.outputFiles.map(x=>[x.path.endsWith('.js')?'js':'css',x.text])))))
"""
bundle=json.loads(subprocess.run(['node','-e',bundler],input=client.encode(),stdout=subprocess.PIPE,check=True).stdout)
html='''<!DOCTYPE html><html lang="zh"><head><meta charset=utf-8><style>*{box-sizing:border-box}body{background:#dceafb;color:#191a22;font:14px Arial}#root{height:90vh;max-width:calc(100vw - 90px);margin:40px auto}button{background:transparent;border:none;display:inline-flex;gap:7px;justify-content:center;align-items:center}.btn{border-radius:19px;background:white;height:36px;padding:0 15px}.btn.primary{background:#191a22;color:white}</style><link rel="stylesheet" href="/css"></head><body><div id="root"></div><script src="/js"></script></body></html>'''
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
 try:
  expect(page.locator('output')).to_have_text('0/')
  page.locator('select[aria-label="证据方向"]').select_option('1')
  expect(page.locator('output')).to_have_text('0/1')
  page.locator('select').first.select_option('12')
  expect(page.locator('output')).to_have_text('12/1')
  first=page.locator('.ros-trigger').first
  first.click()
  search=page.get_by_placeholder('搜索选项…')
  expect(search).to_be_focused()
  search.fill('字段')
  expect(page.locator('[role=option]')).to_have_count(1)
  search.press('Enter')
  expect(page.locator('output')).to_have_text('24/1')
  expect(first).to_be_focused()
  first.press('ArrowDown')
  expect(search).to_be_focused()
  search.press('Escape')
  expect(first).to_be_focused()
  expect(page.get_by_role('dialog')).to_be_visible()
  second=page.locator('.ros-trigger').nth(1)
  second.press('Enter')
  page.keyboard.press('ArrowUp')
  page.keyboard.press('Enter')
  expect(page.locator('output')).to_have_text('24/')
  second.click()
  page.get_by_role('option',name='反例').click()
  expect(page.locator('output')).to_have_text('24/2')
  page.locator('.ros-trigger').last.click()
  rect=page.locator('.ros-menu').bounding_box()
  assert rect['x']+rect['width']<=1100 and rect['y']+rect['height']<=780 and rect['x']>=0 and rect['y']>=0,rect
  page.keyboard.press('Escape')
  expect(page.get_by_role('dialog')).to_be_visible()
  button('筛选').click()
  page.locator('.popover .ros-trigger').click()
  search.fill('编号 13')
  page.get_by_role('option',name='编号 13').click()
  expect(page.locator('output')).to_have_text('13/2')
  expect(page.locator('.popover')).to_be_visible()
  page.locator('.popover .ros-trigger').click()
  page.keyboard.press('Escape')
  expect(page.locator('.popover')).to_be_visible()
  button('筛选').click()
  page.keyboard.press('Escape')
  expect(page.get_by_text('done',exact=True)).to_be_visible()
  assert not errors,errors
  print('PASS Select Chromium: 0 and empty values -> hidden native select_option -> filter Chinese -> Enter -> Escape focus -> disabled skip -> optgroup -> edge flip -> nested Escape')
 except Exception:
  print(errors, page.locator('body').inner_text()[:2000])
  raise
 finally:
  browser.close()
