"""Reopen a synthetic 0.11.4 profile under the built desktop application."""
from native import *
import base64,uuid,hashlib
os.environ['NO_PROXY']='localhost,127.0.0.1'
def verify(baseline):
    prior=temp/'baseline'
    prior.mkdir()
    shutil.copy2(baseline,prior/'ResearchOS.exe')
    release=temp/'ResearchOS.exe'
    import native
    native.app=prior/'ResearchOS.exe'
    with sync_playwright() as pw:
        with session(pw) as p:
            ws=invoke(p,'workspace')['workspaceId']
            data=b'id,value\nunit1,42\nunit2,64\n'
            f=invoke(p,'store_file',workspaceId=ws,name='source.csv',data=base64.b64encode(data).decode())
            pid=str(uuid.uuid4())
            project=dict(kind='project',title='迁移验证',body='旧版测试',rev=0,id=pid,restricted=True)
            rows=[project]
            for k in ('note','paper','task','dataset'):
                rows.append(dict(kind=k,title='升级检查 '+k,body='保留内容',rev=0,id=str(uuid.uuid4()),projectId=pid,files=[f] if k=='dataset' else []))
            prev=invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=rows)['items']
        native.app=release
        with session(pw) as p:
            got=invoke(p,'workspace')
            assert ws==got['workspaceId']
            old={x['id']:x for x in prev}
            assert len(old)==5
            assert {x['id']:x for x in got['items']}==old
            assert hashlib.sha256(base64.b64decode(invoke(p,'read_file',hash=f['hash'],workspaceId=ws))).hexdigest()==f['hash']
            click(p,"切换项目");p.locator(".projectName15").filter(has_text="迁移验证").click()
            updated=invoke(p,'commit',workspaceId=ws,key=str(uuid.uuid4()),items=[dict(old[pid],body='升级后写入')])
            assert next(x for x in updated['items'] if x['id']==pid)['rev']==old[pid]['rev']+1
            assert any(x['body']=='旧版测试' for x in invoke(p,'history',workspaceId=ws,id=pid))
            print("PASS 0.11.4 upgrade, 5 unchanged records, original attachment hash, new write and previous revision")
if __name__=="__main__":verify(sys.argv[1])
