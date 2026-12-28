"""Synthetic frontend integration. Run from app, in isolation, with Python Playwright."""
import json
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright, expect

bundle = r"""
const esbuild = require("esbuild")
const built = esbuild.buildSync({
  stdin: {contents: `
    import { createRoot } from 'react-dom/client'
    import { useState } from 'react'
    import { Editor } from './src/Editor'
    import { makeItem } from './src/model'
    import { readSheet, review, emptyPlan } from './src/data/engine'
    import './src/data/data.css'
    import './src/style.css'
    const csv="id,x\\nA,2\\nA,4\\nB,7"
    window.__TAURI_INTERNALS__={invoke:async cmd=>{
      if(cmd==='read_file')return btoa(csv)
      throw Error('unexpected '+cmd)
    }}
    const plan={...emptyPlan,id:0,value:1,unit:'u'}
    const original=readSheet(new TextEncoder().encode(csv),'x.csv')
    const {points,summary}=review(original,plan)
    const paper={...makeItem('paper','论文初稿'),rev:1,body:'对照比较'}
    const run={...makeItem('run','离线读数'),rev:1,id:'first',run:{
      plan,summary,points,source:{name:'x.csv',hash:'fixture',size:csv.length},engine:'test-only',layer:'测试表'
    }}
    function Workspace(){
      const [active,set]=useState(paper)
      const [rows,put]=useState([paper,run])
      const a={
        items:rows,projects:[],open:set,edit:set,
        save:async changes=>put([...changes.map(r=>({...r,rev:r.rev+1})),...rows.filter(r=>!changes.some(c=>c.id===r.id))])
      }
      return <>{active?<Editor key={active.id} a={a} initial={active} close={()=>set(null)} after={()=>set(null)}/>:
        <button onClick={()=>set(rows.find(r=>r.id===paper.id))}>重开稿件</button>}</>
    }
    createRoot(document.getElementById('app')).render(<Workspace/>)
  `,resolveDir:process.cwd(), loader:'tsx'},
  platform:'browser',bundle:true,jsx:'automatic',write:false,outdir:'test-only',
  define:{'process.env.NODE_ENV':'"production"'}
})
process.stdout.write(JSON.stringify(built.outputFiles.map(f=>[f.path.endsWith('.css')?'css':'js',f.text])))
"""
output = subprocess.check_output(["node", "-e", bundle])
assets = dict(json.loads(output))
with sync_playwright() as pw:
    options = {"headless": True}
    if os.name == "nt":
        cache = Path.home() / "AppData/Local/ms-playwright"
        browsers = sorted(cache.glob("chromium_headless_shell-*/chrome-headless-shell-win*/chrome-headless-shell.exe"))
        if browsers:
            options["executable_path"] = str(browsers[-1])
    browser = pw.chromium.launch(**options)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.set_default_timeout(3000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/**",lambda r:r.fulfill(status=200, content_type="text/html", body='<!doctype html><meta charset="utf-8"><div id="app"></div>'))
    page.goto("http://localhost/")
    page.add_style_tag(content=assets["css"])
    page.add_script_tag(content=assets["js"])
    def click(name):
        page.get_by_role("button",name=name,exact=True).click()
    def field(name,s):
        page.get_by_label(name,exact=True).fill(s)
    click("证据与关联")
    click("添加图版")
    field("图号","1a")
    field("图注","分组读数")
    page.get_by_label("添加证据").last.select_option("first")
    page.locator('select[aria-label="证据方向"]').select_option("support")
    page.get_by_label("已人工复核").check()
    click("保存")
    click("重开稿件")
    click("证据与关联")
    click("预览冻结")
    click("确认冻结")
    click("离线读数 · v1")
    page.locator(".ev-run svg circle[role=button]").first.click()
    expect(page.locator(".ev-scroll tbody tr")).to_have_count(2)
    page.keyboard.press("Escape")
    click("导出")
    page.get_by_label("附已复核图注").check()
    expect(page.locator(".ev-copy")).to_contain_text("分组读数")
    expect(page.locator(".ev-copy")).not_to_contain_text("离线读数")
    page.keyboard.press("Escape")
    click("新建修回稿")
    expect(page.get_by_label("标题", exact=True)).to_have_value("论文初稿 · 修回 1")
    click("证据与关联")
    expect(page.get_by_label("已人工复核")).not_to_be_checked()
    assert not errors, errors
    print("PASS | Paper editor | frozen panel, trace original two rows, export preview, revision")
    browser.close()
