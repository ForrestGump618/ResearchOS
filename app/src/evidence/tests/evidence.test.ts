import { describe, it, expect } from 'vitest'
import { makeItem, refOf, type Item } from '../../model'
import {
  candidates,
  entries,
  freeze,
  packageText,
  pinned,
  reviewPaper,
  reviewSource,
  revision,
  same,
  type Link,
} from '../record'
function setup() {
  const project: Item = { ...makeItem('project', '研究组'), rev: 1 }
  const source: Item = {
    ...makeItem('reference', '内部资料', project.id),
    rev: 2,
    body: '内部说明',
    scope: 'full',
    publication: 'publication',
  }
  const link: Link = { ...refOf(source), key: 'link', direction: 'support', reason: '不外发', panel: 'p' }
  const item: Item = {
    ...makeItem('paper', '稿件', project.id),
    rev: 1,
    body: '目标论点',
    evidence: [link],
    panels: [
      {
        key: 'p',
        label: '图甲',
        checked: true,
        quote: '目标论点',
        caption: '公开图注',
        definition: '内部样本清单',
      },
    ],
    files: [{ name: '原始.xlsx', size: 280, hash: 'hash' }],
  }
  const all = [project, source, item]
  return { project, source, item, link, all }
}
describe('科研引用、冻结和修回', () => {
  it('T20 更改图版定义不改变已冻结清单', async () => {
    const { item, all } = setup()
    const snapshot = freeze(item, all, await entries(item,all,async()=>[]))
    item.panels[0].definition='新版清单'
    expect(snapshot.panels[0].definition).toBe('内部样本清单')
    expect(same(item,all.map(i=>i.id===item.id?snapshot:i))).toBe(false)
  })
  it('T10 不用当前记录替代旧引用，恢复来源版本，修回独立生成新稿', async () => {
    const { source, item, link, all } = setup()
    const manifest = await entries(item, all, async () => [])
    const snapshot = freeze(item, all, manifest)
    const current = { ...source, rev: 3, body: '更新内容' }
    const original = await pinned(snapshot, link, [current], async () => [current, source])
    expect(original?.body).toBe('内部说明')
    expect(await pinned(snapshot, link, [current], async () => [current])).toBeUndefined()
    item.body = '另一版'
    item.panels[0].caption = '新版图注'
    expect(snapshot.body).toBe('目标论点')
    expect(snapshot.panels[0].caption).toBe('公开图注')
    const revised = revision({ ...snapshot, rev: 1 })
    expect(revised.origin.id).toBe(snapshot.id)
    expect(revised.panels[0].checked).toBe(false)
    expect(snapshot.panels[0].checked).toBe(true)
    expect(revised.id).not.toBe(snapshot.id)
    expect(revised.round).toBe(1)
    expect(revised.date).toBeUndefined()
  })
  it('T10 草稿与来源未核对时，冻结校验失败', () => {
    const { item, all } = setup()
    expect(same({ ...item, body: '改稿' }, all)).toBe(false)
    expect(() => freeze({ ...item, body: '改稿' }, all, [])).toThrow('请先保存')
    expect(() => freeze(item, all, [])).toThrow('核对来源')
  })
  it('T26 面板绑定运行版本的文件指纹，多次引用仅登记一次', async () => {
    const { item, source, link } = setup()
    const run = { ...source, kind: 'run', run: { source: { name: 'x.csv', hash: 'abc', size: 60 } } }
    const paper = {
      ...item,
      evidence: [
        { ...link, kind: 'run' },
        { ...link, kind: 'run', key: 'l2', panel: undefined },
      ],
    }
    const manifest = await entries(paper, [run], async () => [])
    expect(manifest).toHaveLength(1)
    expect(manifest[0].files[0].hash).toBe('abc')
  })
  it('T32/T38 引用来源更正、撤稿与仅摘要需要提示，冻结稿保留当时文本', async () => {
    const { item, source, all, link } = setup()
    const snapshot = freeze(item, all, await entries(item, all, async () => []))
    const changed = { ...source, rev: 3, publication: 'retracted', scope: 'abstract' }
    const warnings = reviewSource(snapshot, link, [changed])
    expect(warnings.join(',')).toContain('撤稿')
    expect(warnings).toContain('仅摘要')
    expect(reviewPaper(item, [{ ...changed, publication: 'correction' }]).join(',')).toContain('勘误')
    expect(snapshot.archive.resources[0].scope).toBe('full')
    expect(snapshot.archive.resources[0].publication).toBe('publication')
  })
  it('T11 项目权限变更、来源已移走或已受限时，导出保守处理', async () => {
    const { item, source, all, project, link } = setup()
    const locked = { ...project, restricted: true }
    expect(packageText(item, [locked, source, item], true).text).toBe('')
    expect(packageText(item, [project, item], true).text).not.toContain('公开图注')
    expect(packageText(item, [project, item, { ...source, restricted: true }], true).text).not.toContain(
      '公开图注',
    )
    const moved = { ...source, projectId: 'other' }
    expect(await pinned(item, link, [moved], async () => [source])).toBeUndefined()
    expect(candidates(item, [...all, moved])).not.toContain(moved)
  })
  it('T60 白名单仅导出标题、正文和选择的已复核图注', () => {
    const { item, all } = setup()
    expect(packageText({ ...item, avatar: '个人头像', token: '凭据' }, all, true).text).toBe(
      '# 稿件\n\n目标论点\n\n## 图甲\n\n公开图注\n',
    )
    expect(packageText(item, all, false).text).toBe('# 稿件\n\n目标论点\n')
    expect(packageText({ ...item, body: 'https://doi.org/10.0000/fixture' }, all, false).blocked).toBe('')
    expect(packageText({ ...item, body: '改过原文' }, all, true).text).not.toContain('公开图注')
    for (const body of [
      'C:\\work\\private.txt',
      '\\\\host\\note',
      '/Users/researcher/study',
      'file:///src',
      'token=example',
      '![图片](chart.jpg)',
      '/home/researcher',
      '私有：/mnt/storage',
    ]) {
      expect(packageText({ ...item, body }, all, false).text).toBe('')
    }
  })
})
