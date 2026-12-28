"""Run from work/app with python src/planning/tests/check_ui.py. Synthetic records only."""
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
    import { Planning, prepareSave } from './src/planning'
    import { makeItem } from './src/model'
    function Example(){
      const [item,set] = useState(()=>makeItem('experiment','甲'))
      const [rows,commit] = useState([{...makeItem('dataset','数据甲'),id:'dataset',rev:1}])
      return <>
        <button onClick={()=>commit(rows.map(x=>x.id==='dataset'?{...x,rev:x.rev+1}:x))}>换版</button>
        <button onClick={()=>{set(makeItem('delivery','乙'));commit([])}}>换送测</button>
        <Planning key={item.id} item={item} items={rows} onChange={(v)=>set({...item,...v})}/>
        <button onClick={()=>{ const changes=prepareSave(item,rows); commit([...changes,...rows.filter(r=>!changes.some(c=>c.id===r.id))]);set(changes[0]) }}>提交</button>
        <output hidden>{JSON.stringify(rows)}</output>
      </>
    }
    createRoot(document.getElementById('app')).render(<Example/>)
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
    page = browser.new_page(viewport={"width": 480, "height": 800})
    page.set_default_timeout(3000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/**",lambda route:route.fulfill(status=200, content_type="text/html", body='<!doctype html><meta charset="utf-8"><div id="app"></div>'))
    page.goto("http://localhost/")
    page.add_style_tag(content="body{font:14px sans-serif;--line:#ddd;--ink:#222;--muted:#667;--green:#073}button{border:0;background:none;display:inline-flex;align-items:center}"+assets["css"])
    page.add_script_tag(content=assets["js"])
    def click(name):
        page.get_by_role("button",name=name,exact=True).click()
    def field(name,s):
        page.get_by_label(name,exact=True).fill(s)
    def saved():
        return json.loads(page.locator("output").text_content())
    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for k in ("试剂","耗材","仪器"):
        click("核对"+k)
    click("提交")
    assert all(r["checked"] for r in saved()[0]["plan"]["resources"])
    page.get_by_text("耗材",exact=True).click()
    field("需要量","3")
    field("单位","盒")
    field("现存量","4")
    field("其他预留","3")
    expect(page.get_by_text("缺 2 盒",exact=True).first).to_be_visible()
    page.get_by_text("登记出入与预留").click()
    field("登记数量","2")
    click("发货")
    assert page.get_by_text("缺 2 盒",exact=True).count()
    field("登记数量","2")
    click("到货")
    fit()
    click("确认备齐")
    page.locator('select').filter(has=page.locator('option[value=dataset]')).select_option("dataset",force=True)
    field("许可有效至（可选）","2000-01-01")
    expect(page.get_by_text("许可已到期，待复核").first).to_be_visible()
    field("许可有效至（可选）","")
    click("提交")
    click("换版")
    click("确认实际开始")
    expect(page.get_by_role("alert")).to_contain_text("版本变更")
    click("确认使用 v2")
    field("总等待（小时）","48")
    click("确认实际开始")
    click("提交")
    start = saved()[0]["plan"]["started"]
    assert saved()[0]["plan"]["inputs"][0]["rev"]==2
    print("PASS T30 | expire, clear, save, block changed dataset, confirm version two and start")
    field("总等待（小时）","66")
    expect(page.get_by_text("顺延 18 小时")).to_be_visible()
    click("提交")
    assert saved()[0]["plan"]["started"] == start
    fit()
    click("换送测")
    field("每隔几天跟进","3")
    click("确认已送出")
    click("已跟进")
    click("部分到件")
    field("本次记录","第一批")
    click("登记部分到件")
    click("提交")
    assert len(saved())==2 and saved()[0]["status"]=="waiting"
    click("完整到件")
    field("本次记录","第二批")
    click("确认已收齐")
    click("提交")
    assert len(saved())==2 and saved()[0]["status"]=="done"
    assert saved()[1]["id"]==saved()[0]["plan"]["qcId"]
    fit()
    assert not errors, errors
    print("PASS | Planning | 480px | manual checks, stock, timing, partial and full receipt, single QC")
    browser.close()
