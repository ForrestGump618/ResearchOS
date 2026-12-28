"""Avatar React checks on local, in-memory image fixtures and simulated IPC. Run from app/."""
import base64, json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

bundle=r"""
const esbuild = require("esbuild")
const files = esbuild.buildSync({
 stdin: {contents: 
 "import { createRoot } from 'react-dom/client';"+
 "import { useState } from 'react';"+
 "import { Avatar } from './src/Avatar';"+
 "import './src/style.css';"+
 "window.commits=[];"+
 "window.__TAURI_INTERNALS__={invoke:async(cmd,{data})=>{if(cmd!=='save_avatar')throw Error('unexpected command'); if(window.fail)throw Error('disk-full'); window.commits.push(data);return data}};"+
 "function App(){let [img,save]=useState(),[show,set]=useState(true);return show?<Avatar avatar={img} close={()=>set(false)} changed={d=>{save(d);set(false)}}/>:<button onClick={()=>set(true)}>重开</button>}"+
 "createRoot(document.getElementById('app')).render(<App/>)",
 resolveDir:process.cwd(),loader:'tsx'},
 platform:'browser',bundle:true,jsx:'automatic',write:false,outdir:'unused',
 define:{'process.env.NODE_ENV':'"production"'}
})
process.stdout.write(JSON.stringify(files.outputFiles.map(f=>[f.path.endsWith('.css')?'css':'js',f.text])))
"""
assets=dict(json.loads(subprocess.check_output(['node','-e',bundle])))
with sync_playwright() as p:
    options={'headless':True}
    if os.name=='nt':
        cache=Path.home()/'AppData/Local/ms-playwright'
        browsers=sorted(cache.glob('chromium_headless_shell-*/chrome-headless-shell-win*/chrome-headless-shell.exe'))
        if browsers: options['executable_path']=str(browsers[-1])
    browser=p.chromium.launch(**options)
    page=browser.new_page(viewport={'width':1024,'height':640},reduced_motion='reduce')
    page.set_default_timeout(3000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><meta charset="utf-8"><div id="app"></div>'))
    page.goto('http://localhost/')
    page.add_style_tag(content=assets['css'])
    page.add_script_tag(content=assets['js'])
    def button(name): return page.get_by_role('button',name=name,exact=True)
    def shape(w,h,mime='image/png'):
        payload=page.evaluate("""([w,h,mime])=>{
          let c=document.createElement('canvas'); c.width=w;c.height=h
          const t=c.getContext('2d')
          for(let i=0;i<w;i++){
            t.fillStyle='rgb('+Math.round(225*i/w+20)+',30,0)'
            t.fillRect(i,0,1,h)
          }
          return c.toDataURL(mime,.98).split(',')[1]
        }""",[w,h,mime])
        return base64.b64decode(payload)
    def pick(data,mime='image/png',keyboard=False):
        file=dict(name={'image/png':'f.png','image/jpeg':'f.jpg','image/webp':'f.webp'}[mime],mimeType=mime,buffer=data)
        if keyboard:
            button('选择本地图片').focus()
            with page.expect_file_chooser() as info:
                page.keyboard.press('Enter')
            info.value.set_files(file)
        else: page.locator('input[type=file]').set_input_files(file)
    def canvas():return page.locator('canvas')
    def preview():return canvas().evaluate("el=>el.toDataURL()")
    def save():
        expect(button('保存')).to_be_enabled()
        copy=preview()
        button('保存').focus()
        page.keyboard.press('Enter')
        expect(button('重开')).to_be_visible()
        assert page.evaluate("window.commits.at(-1)") == copy
        png=base64.b64decode(copy.split(',')[1])
        assert int.from_bytes(png[16:20],'big')==512 and int.from_bytes(png[20:24],'big')==512
        assert b'eXIf' not in png
        button('重开').click()
        expect(button('保存')).to_be_enabled()
        assert preview()==copy
    wide=shape(240,120)
    pick(wide,keyboard=True)
    expect(button('保存')).to_be_enabled()
    before=preview()
    canvas().press('ArrowRight')
    assert preview()!=before
    page.get_by_label('缩放').press('End')
    expect(page.get_by_label('缩放')).to_have_value("3")
    for i in range(12):canvas().press('ArrowDown')
    assert canvas().evaluate("el=>[[0,0],[511,511],[511,0],[0,511]].every(([x,y])=>el.getContext('2d').getImageData(x,y,1,1).data[1]<80)")
    save()
    print('PASS T59: keyboard file selection, position, zoom, save and reload with in-memory IPC')
    pick(shape(90,180,'image/webp'),'image/webp')
    save()
    jpeg=shape(240,120,'image/jpeg')
    exif=bytes.fromhex('ffe1002245786966000049492a0008000000010012010300010000000600000000000000')
    pick(jpeg[:2]+exif+jpeg[2:],'image/jpeg')
    expect(button('保存')).to_be_enabled()
    assert canvas().evaluate("el=>{let t=el.getContext('2d');return t.getImageData(255,460,1,1).data[0]-t.getImageData(255,50,1,1).data[0]>55}")
    save()
    print('PASS T56: landscape PNG, portrait WebP, orientation 6 JPEG, preview matches 512px PNG, no EXIF')
    expected=preview()
    for data,mime in [(b'bad','image/png'),(wide,'image/jpeg'),(b'0'*(10*1024*1024+1),'image/png'),(wide[:16]+(50000).to_bytes(4,'big')+(900).to_bytes(4,'big')+wide[24:],'image/png')]:
        pick(data,mime)
        expect(page.locator('.error')).to_be_visible()
        expect(button('保存')).to_be_disabled()
        assert preview()==expected
    pick(wide)
    expect(button('保存')).to_be_enabled()
    page.evaluate('window.fail=true')
    button('保存').click()
    expect(page.locator('.error')).to_contain_text('disk-full')
    page.evaluate('window.fail=false')
    page.keyboard.press('Escape')
    button('重开').click()
    expect(button('保存')).to_be_enabled()
    assert preview()==expected
    print('PASS T57: invalid bytes, MIME mismatch, size and pixel limits, injected I/O failure, preserved previous image')
    for cancel in ['取消','Esc']:
        pick(wide)
        expect(button('保存')).to_be_enabled()
        if cancel=='取消':button(cancel).click()
        else:page.keyboard.press('Escape')
        button('重开').click()
        expect(button('保存')).to_be_enabled()
        assert preview()==expected
    button('恢复默认').click()
    expect(button('重开')).to_be_visible()
    assert page.evaluate("window.commits.at(-1)===null && window.commits.length===4")
    print('PASS T58: cancel, Esc, restore default, with in-memory file fixtures only')
    assert not errors,errors
    browser.close()
