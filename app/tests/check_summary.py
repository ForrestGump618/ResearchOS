"""Run the compiled UI against an isolated in-memory bridge. Never call external services."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
import os

root=Path(__file__).resolve().parents[1]
dist=(root/'dist').resolve()
def serve(route):
    path=(dist/(urlparse(route.request.url).path.lstrip('/') or 'index.html')).resolve()
    if path.is_relative_to(dist) and path.is_file():
        route.fulfill(path=path)
    else:
        route.abort()
mock=r"""
const time=new Date().toISOString()
const local={id:"dataset-x",title:"汇总导入检查",kind:"dataset",rev:1,body:"",createdAt:time,updatedAt:time,projectId:"p"}
const project={...local,id:"p",kind:"project",title:"Project",projectId:undefined}
window.snapshot={workspaceId:"temporary",root:"test",items:[local,project]}
window.forbidden=[]
const stored=new Map()
window.__TAURI_INTERNALS__={invoke:async (cmd,args={})=>{
 if (cmd==="store_file"){stored.set("hash",args.data);return {hash:"hash",name:args.name,size:39}}
 if (cmd==="read_file")return stored.get(args.hash)
 if (cmd==="commit"){
   for(const x of structuredClone(args.items)){
     const i=snapshot.items.findIndex(t=>t.id===x.id)
     x.rev++
     if(i<0)snapshot.items.push(x);else snapshot.items[i]=x
   }
 }
 if(["export_text","export_file","ask_model","find_papers"].includes(cmd))window.forbidden.push(cmd)
 return structuredClone(snapshot)
}}
"""
def run(page):
    page.route('**/*',serve)
    page.add_init_script(mock)
    page.set_default_timeout(4800)
    page.goto('http://localhost/')
    def b(s):return page.get_by_role('button',name=s,exact=True).first
    def opt(s):return page.get_by_role('option',name=s,exact=True)
    b('全局搜索').click()
    page.locator('[cmdk-input]').fill('汇总导入检查')
    page.keyboard.press('Enter')
    page.locator('.dl-pick input[type=file]').set_input_files(dict(name='downstream.csv',mimeType='text/csv',buffer=b'group,value\nA,3.5\nB,4.75\n'))
    page.locator('.dl-origin .ros-trigger').click()
    opt('汇总表').click()
    page.locator('.dl-settings .ros-trigger').first.click()
    opt('2 · value').click()
    notice=page.get_by_text('仅有汇总表，缺少上游原始观测。这里只描述表中数值。',exact=True)
    expect(notice).to_be_visible()
    b('保存版本').click()
    expect(b('运行并冻结')).to_be_enabled()
    assert page.evaluate('snapshot.items[0].lab.layer')=='汇总表'
    b('运行并冻结').click()
    expect(b('本机复算')).to_be_enabled()
    expect(notice).to_be_visible()
    page.locator('.dl-origin summary').click()
    expect(page.get_by_text('未做独立环境验证',exact=False)).to_be_visible()
    assert '已验证复算' not in page.locator('body').inner_text()
    assert page.evaluate('snapshot.items.find(x=>x.kind==="run").run.layer')=='汇总表'
    page.screenshot(path=root.parent/'qa'/'summary-T16.png')
    b('本机复算').click()
    expect(page.get_by_text('本机复算与原结果一致',exact=True)).to_be_visible()
    expect(notice).to_be_visible()
    assert '已验证复算' not in page.locator('body').inner_text()
    print('T16 PASS · public summary table import, save, freeze, same-engine replay, missing upstream preserved, no verified-reproduction status')
    page.evaluate("snapshot.items[1].restricted=true;window.dispatchEvent(new Event('focus'))")
    expect(page.get_by_text('受限材料，已停用原件和结果导出。',exact=True)).to_be_visible()
    for label in ['原件','汇总 CSV','本页 SVG']:
        expect(b(label)).to_have_count(0)
    assert not page.evaluate('window.forbidden')
    print('T11 UI PASS · frozen results, project restrictions revoked local export controls. IPC double captured no external calls.')
with sync_playwright() as p:
    cache=Path(os.environ.get("USERPROFILE",''))/'AppData/Local/ms-playwright'
    exe=sorted(cache.glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    browser=p.chromium.launch(**({'executable_path':str(exe[-1])} if exe else {}))
    page=browser.new_page(viewport={'width':1300,'height':820})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        run(page)
        assert not errors,errors
    except Exception:
        print(errors,page.locator('body').inner_text()[-750:])
        raise
    finally:
        browser.close()
