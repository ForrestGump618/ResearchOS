"""DateInput checks on the actual React components. Run from app/."""
import json,os,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
bundle=r"""
const esbuild = require("esbuild")
const files = esbuild.buildSync({
 stdin: {contents: 
 "import { createRoot } from 'react-dom/client';"+
 "import { useState } from 'react';"+
 "import { DateInput } from './src/DateInput';"+
 "import 'react-day-picker/style.css';"+
 "import './src/style.css';"+
 "function App(){let [d,set]=useState('2026-07-15'),[t,hh]=useState('16:17'),[s,both]=useState('');"+
 "return <div style={{position:'absolute',bottom:10,right:10,width:230,overflow:'hidden'}}><label>日期甲<DateInput type='date' value={d} min='2026-07-10' onChange={e=>set(e.target.value)}/></label><label>钟点<DateInput type='time' value={t} onChange={e=>hh(e.currentTarget.value)}/></label><DateInput aria-label='时刻' type='datetime-local' value={s} onChange={e=>both(e.currentTarget.value)}/><output>{[d,t,s].join(',')}</output></div>}"+
 "createRoot(document.getElementById('app')).render(<App/>)",
 resolveDir:process.cwd(),loader:'tsx'},
 platform:'browser',bundle:true,jsx:'automatic',write:false,outdir:'unused',
 define:{'process.env.NODE_ENV':'"production"'}
})
process.stdout.write(JSON.stringify(files.outputFiles.map(f=>[f.path.endsWith('.css')?'css':'js',f.text])))
"""
assets=dict(json.loads(subprocess.check_output(['node','-e',bundle])))
with sync_playwright() as p:
    params={'headless':True}
    ch=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/chrome-headless-shell-win*/chrome-headless-shell.exe'))
    if ch:params['executable_path']=str(ch[-1])
    browser=p.chromium.launch(**params)
    page=browser.new_page(viewport={'width':900,'height':620})
    page.set_default_timeout(2000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><meta charset="utf-8"><div id="app"></div>'))
    page.goto('http://localhost/')
    page.add_style_tag(content=assets['css'])
    page.add_script_tag(content=assets['js'])
    day=page.get_by_label('日期甲',exact=True)
    time=page.get_by_label('钟点',exact=True)
    both=page.get_by_label('时刻',exact=True)
    day.click()
    expect(page.locator('[data-day="2026-07-09"] button')).to_be_disabled()
    page.locator('[data-day="2026-07-24"] button').click()
    expect(day).to_have_value('2026-07-24')
    expect(day).to_be_focused()
    time.press('ArrowDown')
    page.get_by_role('listbox',name='时',exact=True).get_by_role('option',name='19',exact=True).click()
    page.get_by_role('listbox',name='分',exact=True).get_by_role('option',name='59',exact=True).click()
    page.get_by_role('button',name='确定').click()
    expect(time).to_have_value('19:59')
    time.fill('12:37')
    expect(page.locator('output')).to_contain_text('12:37')
    both.fill('2026-08-01 10:33')
    expect(page.locator('output')).to_contain_text('2026-08-01T10:33')
    both.click()
    page.wait_for_timeout(150)
    box=page.locator('[role=dialog]').bounding_box()
    assert box['x']>=0 and box['y']>=0 and box['x']+box['width']<=900 and box['y']+box['height']<=620,box
    page.keyboard.press('Tab')
    assert page.locator('[role=dialog] :focus').count()==1
    page.keyboard.press('Escape')
    expect(both).to_be_focused()
    both.click()
    page.get_by_role('button',name='清除').click()
    expect(both).to_have_value('')
    expect(page.locator('output')).to_have_text('2026-07-24,12:37,')
    assert not page.locator('input[type=date],input[type=time],input[type=datetime-local],select').count()
    assert not errors,errors
    print('PASS DateInput | local calendar, min, clock and any minute, keyboard, Esc and Tab, clear, 900x620 collision, no native pickers')
    browser.close()
