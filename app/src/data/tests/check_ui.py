import subprocess, os, pathlib, json
from playwright.sync_api import sync_playwright, expect
client=r"""
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {DataLab} from './src/data/index.tsx';
import {makeItem} from './src/model.ts';
const files=new Map();
window.__TAURI_INTERNALS__={invoke:async (cmd,args)=>{
  if(cmd==='store_file'){files.set('hash',args.data);return {name:args.name,hash:'hash',size:100}}
  if(cmd==='read_file')return files.get('hash')
  if(cmd==='export_text'){window.output=args;return 'out'}
  throw Error(cmd)
}};
function Harness(){
 const [items,setItems]=useState([{...makeItem("dataset","测试"),id:"input"}])
 const [id,open]=useState("input")
 async function save(xs,m){setItems(items=>[...items.filter(x=>!xs.some(y=>x.id===y.id)),...xs.map(x=>({...x,rev:x.rev+1}))]);}
 return <DataLab item={items.find(x=>x.id===id)} items={items} save={save} open={x=>open(x.id)} />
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
  page.locator('input[type=file]').set_input_files(dict(name='synthetic.csv',mimeType='text/csv',buffer=b'id,g,measurement,batch\nA,X,1,p\nA,X,3,p\nB,Y,4,q\nC,X,ND,p\nD,X,0,p\n'))
  for idx,col in enumerate([2,0,1,3]):page.locator('.dl-settings select').nth(idx).select_option(str(col))
  page.locator('.dl-settings input').fill("mL")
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
  page.get_by_role('button',name='X · A · 2，查看贡献行').click()
  expect(page.get_by_text('贡献行 · 2 行',exact=True)).to_be_visible()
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
  expect(button('运行 2')).to_be_enabled()
  page.set_viewport_size({'width':900,'height':620})
  assert page.locator('.dl-lab').evaluate('e=>e.scrollWidth<=e.clientWidth')
  assert not errors,errors
  print('PASS data workbench Chromium with in-memory IPC: import -> mapping -> QC -> exclusion -> expected IDs -> save -> freeze -> point trace -> SVG/CSV -> local replay -> historical list -> 900px')
 except Exception:
  print(errors, page.locator('body').inner_text()[:2000])
  raise
 finally:
  browser.close()
