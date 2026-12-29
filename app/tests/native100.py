"""Isolated Windows integration. The picker is represented by a fixture grant.
All subsequent operations go through the released WebView and real backend."""
from native import *
import hashlib,uuid
from playwright.sync_api import expect
os.environ['NO_PROXY']='127.0.0.1,localhost'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def hashes(folder):return {f.relative_to(folder).as_posix():sha(f) for f in folder.rglob('*') if f.is_file()}
def rows(p):return invoke(p,'workspace')['items']
def enter(p,pid):
    assert not p.locator(".side10").get_by_text("项目工作台",exact=True).count()
    click(p,"切换项目")
    p.locator(".projectName15").filter(has_text="目录验收").click()
    p.locator(".agentLaunch[aria-pressed=false]").click()
    click(p,"添加资料与工具")
    click(p,"整理目录")
    expect(p.locator(".inlineFiles .rsList>div")).to_have_count(7)
    expect(p.locator(".inlineFiles fieldset")).to_be_enabled()
def run():
  folder=temp/'existing'
  for path,body in {'README.md':'Local QA','raw/a.csv':'x\n1\n','archive/a.csv':'x\n1\n','analysis/check.py.txt':'print(1)','manuscript/draft.md':'[source](../raw/a.csv)','results/value.csv':'v\n1\n','results/second.csv':'v\n2\n'}.items():
    dest=folder/path;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(body.encode())
  start=hashes(folder)
  pid=str(uuid.uuid4())
  with sync_playwright() as pw:
    with session(pw) as p:
      p.set_default_timeout(11000)
      ws=invoke(p,"workspace")['workspaceId']
      token=str(uuid.uuid4())
      path=temp/'isolated'/'Profile'/('link-'+token+'.json')
      path.write_text(json.dumps(dict(workspace=ws,roots=['\\\\?\\'+str(folder.resolve())],cache={})),encoding='utf8')
      invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=[dict(kind='project',title='目录验收',body='',id=pid,rev=0,restricted=True,createdAt="2026-01-01T00:00:00.000Z",studio=dict(id=token,root="existing",files=7,checked="2026-01-01"))])
      p.reload()
      p.locator('.side10').wait_for()
      enter(p,pid)
      choice=p.get_by_role("button",name="选用 raw/a.csv",exact=True)
      choice.click();expect(choice).to_have_attribute("aria-pressed","true")
      p.get_by_role('button',name='用途 raw/a.csv',exact=True).click()
      p.get_by_role('button',name='原始数据',exact=True).click()
      choice.click()
      click(p,"保存目录分类")
      expect(p.locator(".fileStatus")).to_contain_text("已登记")
      initial=[x for x in rows(p) if x.get("studioRole")]
      assert len(initial)==7 and len(set(x['sourceLocal']['hash'] for x in initial))==6
      assert len([x for x in initial if x['kind']=='paper' and 'raw/a.csv' in x['body']])==1
      assert len([x for x in initial if x['kind']=='dataset'])==1
      for w in [740,1024,1440]:
        p.set_viewport_size(dict(width=w,height=820))
        p.wait_for_timeout(200)
        assert p.locator(".inlineFiles .rsList").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert p.locator(".inlineFiles").evaluate("el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1")
        p.get_by_role('button',name='选用 raw/a.csv',exact=True).hover()
        p.wait_for_timeout(180)
        assert p.locator(".purposeText").evaluate_all("""nodes=>nodes.length===7 && nodes.every(el=>getComputedStyle(el).backgroundColor==="rgba(0, 0, 0, 0)" && el.scrollWidth<=el.clientWidth+1)""")
        p.screenshot(path=qa/('native-files-'+str(w)+'.png'),scale='css')
      print("PASS index 7 positions 6 contents, one manuscript, one dataset, three widths",flush=True)
      p.locator(".agentInput textarea").first.fill("整理目录");p.locator(".agentInput textarea").first.press("Enter")
      expect(p.locator(".inlineFiles")).to_contain_text("文件变更")
      assert hashes(folder)==start
      p.get_by_label("已审阅目标路径",exact=False).check()
      click(p,"应用变更")
      expect(p.locator(".fileStatus")).to_contain_text("已应用文件变更")
      assert (folder/'data/a.csv').is_file() and '../data/a.csv' in (folder/'writing/draft.md').read_text()
      print("PASS physical reorganization with Markdown repair",flush=True)
    with session(pw) as p:
      p.set_default_timeout(11000);enter(p,pid)
      click(p,"更多文件操作");click(p,"撤回记录")
      p.get_by_label("已审阅目标路径",exact=False).check()
      click(p,"撤回上次变更")
      expect(p.locator(".fileStatus")).to_contain_text("已撤回文件变更")
      assert hashes(folder)==start
      print("PASS restart + rollback, every hash verified",flush=True)
      test=folder/'raw/a.csv'
      times=test.stat();test.write_bytes(b'x\n7\n');os.utime(test,ns=(times.st_atime_ns,times.st_mtime_ns))
      click(p,"更多文件操作");click(p,"完整验算")
      expect(p.locator(".fileStatus")).to_contain_text("完整验算完成")
      versions=[x for x in rows(p) if x.get('sourceLabel')=='raw/a.csv']
      assert any(x.get('sourceLocal',{}).get('hash')==sha(test) for x in versions)
      assert any(x.get('missing10') for x in versions)
      click(p,"结束文件操作")
      p.locator(".agentLaunch[aria-pressed=true]").click()
      p.locator(".side10 [title='数据与分析'],.side10 [title='文件与数据'],.side10 [title='数据'],.side10 [title='文件']").first.click()
      click(p,"分析结果")
      for i,origin in enumerate(["用户上传","外部智能体"]):
        click(p,"接收外部结果")
        p.locator('.projectDelivery .inputVersions summary').click()
        p.locator('.projectDelivery .fileChoice').filter(has_text='raw/a.csv').first.click()
        click(p,origin)
        p.get_by_placeholder("结果标题").fill("核对"+str(i))
        p.get_by_placeholder("运行编号",exact=False).fill("qa"+str(i))
        p.get_by_label("交付文件").set_input_files(str(folder/'results/value.csv'))
        p.screenshot(path=qa/('native-delivery-'+str(i)+'.png'),scale='css')
        click(p,"保存交付记录")
        p.locator(".projectDelivery").wait_for(state="detached")
        x=next(x for x in rows(p) if x.get('trace',{}).get('origin')==origin)
        assert x['trace']['inputs'][0]['hash']==sha(test) and x['files'][0]['hash']==sha(folder/'results/value.csv')
      snap(p,'history100')
      print("PASS same timestamp drift, both deliveries with verified inputs & outputs",flush=True)

      p.set_viewport_size(dict(width=740,height=820))
      p.locator('.agentLaunch[aria-pressed=false]').click()
      p.locator(".agentInput textarea").first.wait_for()
      p.wait_for_timeout(350)
      assert p.evaluate('document.activeElement.matches(".agentInput textarea")')
      snap(p,"dock100")
      p.keyboard.press("Escape");p.wait_for_timeout(300)
      assert p.evaluate('document.activeElement.matches(".agentLaunch[aria-pressed]")')
      print('PASS narrow assistant keyboard open/close',flush=True)
if __name__=="__main__":run()
