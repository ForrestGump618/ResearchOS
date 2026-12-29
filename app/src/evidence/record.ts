import { makeItem, refOf, type Item, type Attachment } from '../model'
import { queryInput } from '../data/queryInput'
import { runInputWarning, runFacts } from '../results'
export const directions = { open: '待追溯', support: '支持', against: '反驳', method: '方法依据' }
export const scopeNames = {
  unknown: '范围待核对',
  abstract: '仅摘要',
  secondary: '二手引用',
  full: '已读全文',
}
export const paperStates = {
  unknown: '版本待核对',
  preprint: '预印本',
  publication: '正式版',
  correction: '勘误',
  retracted: '撤稿',
}
type Ref = ReturnType<typeof refOf>
export type Link = Ref & {
  key: string
  direction: keyof typeof directions
  location?: string
  reason?: string
  panel?: string
}
export type Panel = {
  key: string
  label: string
  caption?: string
  definition?: string
  quote?: string
  checked?: boolean
}
export type Manifest = Ref & {
  files: Attachment[]
  missing?: boolean
  scope?: string
  publication?: string
  queryInput?: ReturnType<typeof queryInput>['input']
  runFacts?: string
}
export const links = (item: Item): Link[] => item.evidence ?? []
export const panels = (item: Item): Panel[] => item.panels ?? []
export const scope = (item: Item) => scopeNames[item.scope as keyof typeof scopeNames] || scopeNames.unknown
export const pub = (item: Item) =>
  paperStates[item.publication as keyof typeof paperStates] || paperStates.unknown
export const key = (ref: Ref) => ref.id + '@' + ref.rev
export const badge = (x: Item) => (x.kind === 'reference' ? [scope(x), pub(x)].join(' · ') : '')
export function same(item: Item, items: Item[]) {
  const original = items.find((x) => x.id === item.id && x.rev === item.rev && !x.deleted)
  if (!original || !item.rev) return false
  const canonical = (o: Item) =>
    JSON.stringify(o, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    )
  return canonical(original) === canonical(item)
}
export function pickSource(item: Item, reference: Ref, items: Item[]) {
  return items.find((x) => x.id === reference.id && !x.deleted && x.projectId === item.projectId)
}
export function candidates(item: Item, items: Item[], panel?: string) {
  return items.filter(
    (x) =>
      x.id !== item.id &&
      !x.deleted &&
      x.projectId === item.projectId &&
      x.rev > 0 &&
      x.kind !== 'project' &&
      !links(item).some((r) => r.id === x.id && r.panel === panel),
  )
}

type Lookup = (id: string) => Promise<Item[]>
export async function pinned(item: Item, reference: Ref, items: Item[], lookup: Lookup) {
  const current = pickSource(item, reference, items)
  if (current?.rev === reference.rev) return current
  if (!current) return
  const past = await lookup(reference.id)
  return past.find(
    (x) => x.id === reference.id && x.rev === reference.rev && !x.deleted && x.projectId === item.projectId,
  )
}

export function reviewSource(item: Item, link: Link, items: Item[]) {
  const source = pickSource(item, link, items)
  const warnings: string[] = []
  if (!source) return ['来源已移除或项目变化']
  if (source.rev === link.rev && source.querySnapshot) {
    const warning = queryInput(source, items).input.warning
    if (warning) warnings.push(warning)
  }
  if (source.rev === link.rev && source.run) {
    const warning = runInputWarning(source, items)
    if (warning) warnings.push(warning)
    if (source.run.summary?.comparison?.blocked) warnings.push('仅描述统计，组间比较未执行')
    if (source.run.equal === false) warnings.push('本机复算有差异')
  }
  if (source.rev !== link.rev) warnings.push('现为 v' + source.rev + '，待复核')
  if (source.kind === 'reference' && ['correction', 'retracted'].includes(source.publication))
    warnings.push(pub(source) + ' · 请复核')
  if (source.kind === 'reference' && source.scope !== 'full') warnings.push(scope(source))
  if (
    source.kind === 'run' &&
    source.analysisId &&
    items.some(
      (x) =>
        x.kind === 'run' &&
        !x.deleted &&
        x.projectId === item.projectId &&
        x.analysisId === source.analysisId &&
        x.createdAt > source.createdAt,
    )
  )
    warnings.push('已有后续运行，仍引用旧版本')
  if (link.direction === 'open') warnings.push('待追溯')
  return warnings
}

export function reviewPaper(item: Item, items: Item[]) {
  const notes: string[] = []
  if (!item.body.trim()) notes.push('正文为空')
  for (const panel of panels(item)) {
    const label = panel.label || '未命名图版'
    if (!panel.checked) notes.push(label + ' · 待人工复核')
    if (!panel.caption?.trim()) notes.push(label + ' · 未写图注')
    if (!links(item).some((l) => l.panel === panel.key)) notes.push(label + ' · 尚未关联来源')
    if (panel.quote && !item.body.includes(panel.quote)) notes.push(label + ' · 正文定位已失效')
  }
  for (const link of links(item)) {
    const warnings = reviewSource(item, link, items)
    if (warnings.length) notes.push(link.title + ' · ' + warnings.join('，'))
  }
  return notes
}
export function attachments(item: Item) {
  const values: Attachment[] = [...(item.files ?? [])]
  const source = item.run?.source ?? item.lab?.source
  if (source && !values.some((f) => f.hash === source.hash)) values.push(source)
  return values.map(({ name, hash, size }) => ({ name, hash, size }))
}
export async function entries(item: Item, items: Item[], lookup: Lookup) {
  const seen = new Set<string>()
  const resources: Manifest[] = []
  for (const link of links(item)) {
    if (seen.has(key(link))) continue
    seen.add(key(link))
    const source = await pinned(item, link, items, lookup)
    const query = source?.querySnapshot ? queryInput(source, items) : undefined
    const files = source ? attachments(source) : []
    if (query?.file && !files.some((f) => f.hash === query.file!.hash)) {
      const { name, size, hash } = query.file
      files.push({ name, size, hash })
    }
    resources.push({
      ...refOf(source || { ...item, ...link }),
      files,
      ...(query && { queryInput: query.input }),
      ...(source && runFacts(source) && { runFacts: runFacts(source) }),
      missing: !source,
      scope: source?.scope,
      publication: source?.publication,
    })
  }
  return resources
}

function content(x: Item) {
  return structuredClone({
    body: x.body,
    journal: x.journal,
    date: x.date,
    files: x.files,
    panels: panels(x),
    evidence: links(x),
    restricted: x.restricted,
    round: x.round || 0,
    reply: x.reply,
    stage: x.stage,
  })
}
export function freeze(item: Item, items: Item[], resources: Manifest[], restricted = false): Item {
  if (item.kind !== 'paper' || !same(item, items)) throw Error('请先保存正文和引用，再预览冻结')
  if (links(item).some((link) => !resources.some((r) => key(r) === key(link))))
    throw Error('请重新核对来源版本')
  const snapshot = makeItem('snapshot', item.title + ' · 冻结 v' + item.rev, item.projectId)
  return {
    ...snapshot,
    ...content(item),
    origin: refOf(item),
    restricted: !!(item.restricted || restricted),
    archive: {
      version: 1,
      resources: structuredClone(resources),
      notes: [...new Set([
        ...reviewPaper(item, items),
        ...resources.flatMap((r) => r.queryInput?.warning ? [r.title + ' · ' + r.queryInput.warning] : []),
      ])],
      previous: item.origin,
      at: snapshot.createdAt,
    },
  }
}

export function revision(snapshot: Item): Item {
  if (snapshot.kind !== 'snapshot' && snapshot.kind !== 'paper') throw Error('请选择论文或冻结稿')
  const round = (snapshot.round || 0) + 1
  const name = snapshot.kind==="paper"?snapshot.title:snapshot.origin?.title || snapshot.title
  return {
    ...makeItem('paper', name.replace(/ · 修回 \d+$/, '') + ' · 修回 ' + round, snapshot.projectId),
    ...content(snapshot),
    panels: panels(snapshot).map((p) => ({ ...p, checked: false })),
    origin: refOf(snapshot),
    date: undefined,
    stage: '修回',
    reply: '',
    round,
  }
}

export function restricted(x: Item, all: Item[]) {
  return !!(
    x.restricted ||
    (x.projectId &&
      !all.some((p) => p.id === x.projectId && p.kind === 'project' && !p.deleted && !p.restricted))
  )
}

// Block path-like strings and secrets in the selected text. The user also reviews the actual output.
const privateText =
  /(?:file:|(?:^|[^a-z\d])[a-z]:[\\/]|\\\\|~[\\/]|(?:^|[\s(\[<"'：=，。])\/[^\s/]+\/|(?:^|[^\w])\/(?:home|Users|Volumes|mnt|var|tmp|private|server|opt|media|root|etc)(?:\/|$)|%[a-z_]+%[\\/]|%2[fF]|%5[cC]|-----BEGIN|(?:password|token|api[-_ ]?key|secret|密码|口令|密钥)\s*[:=：]|Bearer\s+|sk-[a-z0-9_-]{12,}|data:|!\[|<img\b)/im
export function packageText(item: Item, all: Item[], includeFigures: boolean) {
  const excluded = ['附件、来源记录、内部批注与设备元数据']
  if (restricted(item, all)) return { text: '', blocked: '项目受限或权限待核对', excluded }
  const title = item.kind === 'snapshot' ? item.origin?.title || item.title : item.title
  const sections = ['# ' + title, item.body]
  if (includeFigures)
    for (const panel of panels(item)) {
      const linked = links(item).filter((l) => l.panel === panel.key)
      if (
        !panel.checked ||
        !panel.caption?.trim() ||
        !linked.length ||
        (panel.quote && !item.body.includes(panel.quote))
      ) {
        excluded.push((panel.label || '图版') + ' · 图注、来源或复核未齐')
        continue
      }
      const unsafe = linked.some((l) => {
        const x = pickSource(item, l, all)
        return !x || restricted(x, all) || reviewSource(item, l, all).length > 0
      })
      if (unsafe) {
        excluded.push((panel.label || '图版') + ' · 来源受限、待追溯或版本待复核')
        continue
      }
      sections.push('## ' + panel.label, panel.caption)
    }
  const text = sections.join('\n\n').trim() + '\n'
  if (privateText.test(text))
    return { text: '', blocked: '所选内容可能含本机路径、凭据或嵌入文件，请先在稿件中清理', excluded }
  return { text, blocked: '', excluded }
}
