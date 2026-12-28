"""Follow-up acceptance checks. Run from app/ after npm run build, using browser storage in place of IPC."""
from pathlib import Path
import os,sys
from playwright.sync_api import sync_playwright,expect
from datetime import date
sys.path.insert(0,str(Path.cwd()/'tests'))
from smoke import mock
dist=Path.cwd()/'dist'
def serve(r):
    name=r.request.url.split("http://localhost/")[-1] or 'index.html'
    f=(dist/name).resolve()
    if f.is_relative_to(dist) and f.is_file():
        r.fulfill(path=f,content_type={'.css':'text/css','.js':'text/javascript','.html':'text/html'}.get(f.suffix,'text/plain')+'; charset=utf-8')
    else:r.abort()
with sync_playwright() as p:
    options={'headless':True}
    if os.name=='nt':
        cache=Path.home()/'AppData/Local/ms-playwright'
        ch=sorted(cache.glob('chromium_headless_shell-*/chrome-headless-shell-win*/chrome-headless-shell.exe'))
        if ch: options['executable_path']=str(ch[-1])
    browser=p.chromium.launch(**options)
    page=browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce')
    page.set_default_timeout(3000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',serve)
    page.add_init_script(mock)
    page.goto('http://localhost/')
    def button(s):return page.get_by_role('button',name=s,exact=True).first
    def click(s):button(s).click()
    def rows():return page.evaluate("JSON.parse(localStorage.snapshot).items")
    def title(s):page.get_by_label('标题',exact=True).fill(s)
    def new(kind,t):
        click('新建')
        if kind in ['日程','任务','记录','实验','项目']:click(kind)
        else:
            page.locator('.kindMore').click()
            page.locator('.moreKinds').get_by_role('button',name=kind,exact=True).click()
        title(t)
    def open_record(q):
        page.keyboard.press('Control+k')
        page.locator('[cmdk-input]').fill(q)
        page.locator('[cmdk-item]').filter(has=page.locator('b',has_text=q)).first.click()
        expect(page.get_by_label('标题',exact=True)).to_have_value(q)
    def reset():
        page.evaluate('localStorage.clear()')
        page.reload()
        page.locator('.calendar').wait_for()
    page.locator('.calendar').wait_for()
    assert not page.locator('.boardCard,.clockTile,.dl-pair,.projects .projectList button').count()
    profile=page.locator('.rail > :first-child')
    for i in range(2):
        assert profile.get_attribute('aria-label')=='个人头像' and not profile.inner_text().strip()
        page.locator('.baseNav button').last.click()
    click('资产库');click('时间轴')
    page.locator('.timeGrid').wait_for()
    print('PASS T45/T51: empty calendar, folded and expanded avatar, separate timeline button')
    button('全局搜索').focus()
    page.keyboard.press('Enter')
    page.locator('[cmdk-input]').wait_for()
    page.keyboard.insert_text('新建记录')
    page.locator('[cmdk-input]').dispatch_event('keydown',dict(key='Enter',code='Enter',isComposing=True,bubbles=True))
    expect(page.locator('[cmdk-input]')).to_be_visible()
    page.keyboard.press('Escape')
    expect(button('全局搜索')).to_be_focused()
    page.keyboard.press('Control+n')
    page.get_by_label('标题',exact=True).wait_for()
    page.keyboard.insert_text('活动甲')
    page.keyboard.press('Enter')
    page.locator('.agendaItem').wait_for()
    print('PASS T36: keyboard-only search, synthetic IME guard, Escape focus restoration, create with Enter')
    reset()
    new('文献','研究甲')
    page.get_by_label('DOI',exact=True).fill('10.0000/mock')
    click('证据与关联')
    page.locator('label').filter(has_text='可核对范围').locator('select').first.select_option('secondary')
    click('创建')
    new('记录','资料摘录')
    click('证据与关联')
    page.locator('select[aria-label=添加证据]').select_option(index=1)
    expect(page.get_by_text('二手引用',exact=False)).to_be_visible()
    click('创建')
    new('任务','核对资料')
    if not page.locator('.fields').count():click('安排时间')
    page.locator('input[data-date-type=date]').last.fill(date.today().isoformat())
    click('创建')
    expect(page.locator('.followPane')).to_be_visible()
    click('已跟进')
    assert sorted(r['kind'] for r in rows())==['note','reference','task']
    assert not page.locator('.dl-pair').count()
    print('PASS T38/T46/T54: secondary source, manual citation, note and follow-up task with no sample, inventory or dataset')
    reset()
    click('新建项目')
    title('项目甲')
    page.get_by_label('实验看板').check()
    click('创建')
    page.locator('.board').wait_for()
    click('新建')
    title('未排程实验')
    click('创建')
    expect(page.locator('.boardCard')).to_have_count(1)
    assert 'EP' not in page.locator('.boardCard').inner_text()
    click('时间轴')
    assert not page.locator('.clockTile,.allRow .mini').count()
    print('PASS T01: one card, no EP, unscheduled experiment absent from timeline')
    click('项目甲')
    new('会议','讨论甲')
    page.get_by_label('正文',exact=True).fill('行动项甲')
    click('创建')
    open_record('讨论甲')
    click('转为任务')
    expect(page.get_by_label('标题',exact=True)).to_have_value('行动项甲')
    if not page.locator('.timing .fields').count():page.locator('.timing .metaToggle').click()
    page.locator('.timing input[data-date-type=date]').first.fill(date.today().isoformat())
    click('创建')
    open_record('讨论甲')
    click('转为任务')
    expect(page.get_by_label('标题',exact=True)).to_have_value('行动项甲')
    click('取消')
    tasks=[i for i in rows() if i['kind']=='task']
    assert len(tasks)==1
    click('时间轴')
    page.locator('.agendaItem').filter(has_text='行动项甲').get_by_role('button',name='完成',exact=True).click()
    expect(page.locator('.agendaItem').filter(has_text='行动项甲')).to_contain_text('已完成')
    click('项目甲')
    click('已完成')
    expect(page.locator('.recordLine').filter(has_text='行动项甲')).to_have_count(1)
    open_record('讨论甲')
    expect(page.locator('.editor .listLine').filter(has_text='行动项甲')).to_contain_text('已完成')
    print('PASS T12: convert meeting action twice, complete once via timeline, status reflected in project and minutes')
    assert not errors,errors
    browser.close()

