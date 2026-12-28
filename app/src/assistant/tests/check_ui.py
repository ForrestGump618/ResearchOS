import subprocess, os, pathlib, json
from playwright.sync_api import sync_playwright, expect
client=r"""
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Assistant} from './src/assistant/index.tsx';
import {makeItem} from './src/model.ts';
window.sent=[]
window.__TAURI_INTERNALS__={invoke:async (cmd,args)=>{
  window.sent.push({cmd,args})
  if(cmd==='ask_model')return '<img src="none" onerror="window.bug=true">'
  if(cmd==='find_papers')return {count:1,rows:[{id:'1',source:'MED',title:'synthetic',doi:'test',pmid:'1',year:'2000',journal:'J',authors:'A'}]}
  throw Error(cmd)
}};
function Harness(){
 const [project,setProject]=useState({...makeItem("project","Private"),rev:1,body:'sensitive'})
 const [items,setItems]=useState([{...makeItem("task","private info",project.id),rev:1,follow:'2000-01-01'}])
 async function save(xs,m){setItems(items=>[...items.filter(x=>!xs.some(y=>x.id===y.id)),...xs.map(x=>({...x,rev:x.rev+1}))]);}
 window.lock=()=>setProject({...project,rev:2,restricted:true})
 return <Assistant a={{items,save,open:()=>{}}} project={project} close={()=>{}}/>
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
  button('忽略本版').click()
  expect(page.get_by_text('当前没有待核对的线索')).to_be_visible()
  button('模型问答').click()
  page.get_by_label('完整对话接口').fill('https://example.org/chat')
  page.get_by_label('模型 ID').fill('model')
  page.get_by_label('本次密钥').fill('synthetic-key')
  page.get_by_label('问题',exact=True).fill('do not send in the probe')
  button('测试连接').click()
  expect(page.get_by_text('请仅回复 OK。')).to_be_visible()
  assert not page.evaluate('window.sent')
  button('确认发送').click()
  expect(page.get_by_text('已收到文本回复')).to_be_visible()
  assert page.get_by_label('本次密钥').input_value()==''
  assert page.locator('img').count()==0
  request=page.evaluate('window.sent[0]')
  assert request['args']['input']['text']=='请仅回复 OK。'
  assert 'private info' not in str(request) and 'sensitive' not in str(request)
  button('预览问题').click()
  button('返回编辑').click()
  assert len(page.evaluate('window.sent'))==1
  button('文献检索').click()
  page.get_by_label('公开检索词').fill('public')
  button('预览检索').click()
  button('确认发送').click()
  button('收藏').click()
  expect(button('已收藏')).to_be_visible()
  request=page.evaluate('window.sent[1]')
  assert set(request['args'])=={'scope','query','workspaceId'} and request['args']['query']=='public'
  page.evaluate('window.lock()')
  button('模型问答').click()
  expect(page.get_by_text('受限项目已停用外发',exact=False)).to_be_visible()
  button('文献检索').click()
  expect(page.get_by_text('受限项目已停用外发',exact=False)).to_be_visible()
  assert len(page.evaluate('window.sent'))==2 and not errors,errors
  print('PASS assistant Chromium with in-memory IPC: local mute -> preview -> ephemeral probe -> escaped reply -> cancel -> public query -> save metadata -> restricted project')
 except Exception:
  print(errors, page.locator('body').inner_text()[:2000])
  raise
 finally:
  browser.close()
