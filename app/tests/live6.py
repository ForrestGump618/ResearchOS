from panels5 import *
with sync_playwright() as pw:
 with session(pw) as p:
  click(p,'资产库');click(p,'文献雷达')
  p.get_by_label('追踪关键词').fill('health')
  click(p,'Europe PMC');click(p,'Crossref')
  click(p,'确认检索并保存')
  p.get_by_text("检索中…",exact=False).first.wait_for(state="detached",timeout=115000)
  p.wait_for_timeout(350)
  print(p.locator('.signals6 details small').first.text_content())
  print('Items',p.locator('.result6').count())
  p.screenshot(path=qa2/'follow-live.png',scale='css')

