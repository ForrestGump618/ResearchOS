from panels5 import *
def check(p):
 click(p,'新建项目');title(p,'文献追踪');finish(p,'创建项目')
 click(p,'讨论');click(p,'新建讨论');title(p,'数据复核讨论')
 click(p,'标签')
 f=p.get_by_label('自定义标签');f.fill("复核，例会");f.press('Enter')
 assert_panel(p,'tags')
 click(p,'标签')
 body=p.get_by_label('正文',exact=True)
 body.fill("请整理项目记录")
 body.press("Control+a");click(p,'加粗')
 p.locator('.tiptap strong').wait_for()
 body.press('End');body.press("Enter");click(p,'插入表格')
 p.locator('.tiptap table').wait_for();assert_panel(p,'rich')
 finish(p)
 x=next(t for t in live(p) if t['kind']=='meeting')
 assert x['tags']==['复核','例会'] and '**请整理项目记录**' in x['body'] and '|' in x['body'],x
 print("PASS rich text and tags saved")
 p.locator('.recordLine',has_text='数据复核讨论').click()
 p.locator('.tiptap strong').wait_for();p.locator('.tiptap table').wait_for()
 click(p,'跟进任务');title(p,'确认数据范围');finish(p,'创建任务')
 click(p,'看板');click(p,'确认数据范围');click(p,'安排日程')
 title(p,'核对时间窗')
 assert_panel(p,'schedule6');finish(p)
 t=next(t for t in live(p) if t['kind']=='task')
 ev=next(t for t in live(p) if t['kind']=='event')
 assert ev['parentId']==t['id'] and t['discussionId']==x['id']
 click(p,'确认数据范围');p.locator('.slot6',has_text='核对时间窗').first.wait_for()
 click(p,'关联文件');title(p,'分析数据目录');p.get_by_label('在线文件地址').fill('https://example.org/archive/alpha')
 p.get_by_label('来源与版本').fill('统计组 · 版本 1');assert_panel(p,'source');finish(p)
 click(p,'文件');p.locator('.recordLine',has_text='分析数据目录').wait_for()
 assert next(t for t in live(p) if t['kind']=='sourcefile')['sourceRefs'][0]['id']==t['id']
 click(p,'数据集');shot(p,'datasets');assert not p.locator('.recordLine',has_text='分析数据目录').count()
 click(p,'方法');click(p,'新建方法');title(p,'对照记录');finish(p)
 click(p,'资产库');click(p,'方法')
 p.locator('.recordLine',has_text='对照记录').wait_for()
 assert not p.get_by_role('button',name='样本',exact=True).count()
 print("PASS discussion, task, schedule, source trace and asset sync")
 click(p,'文献');click(p,'文献雷达');assert_panel(p,'radar');p.keyboard.press('Escape')
 click(p,'Milo');click(p,'记忆');p.get_by_label('记忆内容').fill("周五前整理项目材料");click(p,'记住')
 p.get_by_text('周五前整理项目材料',exact=True).wait_for();assert_panel(p,'memory');p.keyboard.press('Escape')
 click(p,'智能工作台');send(p,'新建讨论 周报讨论；跟进任务：完成周报；添加标签：本周；安排日程：2027-01-06 14:00-15:00 归档；关联文件：目录 https://example.org/weekly')
 p.locator('.diff3').nth(3).wait_for();assert_panel(p,'chain6');commitPlan(p,4)
 assert next(t for t in live(p) if t['title']=='完成周报')['tags']==['本周']
 print("PASS five-step assistant chain")
 click(p,'新建');click(p,'随手记');title(p,'思路')
 body=p.get_by_label('正文',exact=True);body.wait_for();p.wait_for_timeout(250)
 height=p.locator('.editor').bounding_box()['height']
 body.fill('记录要点\n'*20);p.wait_for_timeout(250)
 assert p.locator('.editor').bounding_box()['height']>height
 assert_panel(p,'growth');finish(p)
 print("PASS auto grow and idea")
with sync_playwright() as pw:
 with session(pw) as p:check(p)
 with session(pw) as p:
  click(p,'Milo');click(p,'记忆');p.get_by_text('周五前整理项目材料',exact=True).wait_for()
  click(p,'忘记此条');assert not p.get_by_text('周五前整理项目材料',exact=True).count()
  print("PASS restart memory and forget")

