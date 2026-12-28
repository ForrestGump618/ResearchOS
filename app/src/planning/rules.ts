import { makeItem, refOf, type Item } from '../model'

export type Gate = 'done' | 'collected' | 'complete' | 'partial'
export type Requirement = { id: string; gate: Gate }
export type Movement = { at: string; action: string; amount: number; unit: string; lot?: string }
export type Resource = {
  id: string
  category: string
  name?: string
  optional?: boolean
  checked?: string
  location?: string
  spec?: string
  lot?: string
  expires?: string
  need?: number
  unit?: string
  stock?: number
  heldElsewhere?: number
  transit?: number
  held?: number
  used?: number
  journal?: Movement[]
  slot?: string
  until?: string
  booking?: 'requested' | 'confirmed' | 'cancelled' | 'down'
  proof?: string
}
export type Receipt = { at: string; full: boolean; note: string; files: { hash: string; name: string }[] }
export type DatasetRequirement = { id: string; title: string; rev: number; expires?: string }
export type Plan = {
  inputs?: DatasetRequirement[]
  resources?: Resource[]
  needs?: Requirement[]
  hours?: number
  buffer?: number
  target?: string
  started?: string
  collected?: string
  sent?: string
  platform?: string
  intervalDays?: number
  qcId?: string
  response?: string
  promises?: { at: string; old?: string; date?: string }[]
  contacts?: { at: string; note: string; due?: string; next?: string }[]
  receipts?: Receipt[]
}
export const planOf = (item?: Item): Plan => item?.plan ?? {}
export const label = (r: Resource) => r.name?.trim() || r.category
export const whole = (p: Plan) => !!p.receipts?.some((r) => r.full)
const pad = (n: number) => String(n).padStart(2, '0')
export const day = (d = new Date()) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const clock = (d: Date) => pad(d.getHours()) + ':' + pad(d.getMinutes())
export const localTime = (d = new Date()) => day(d) + 'T' + clock(d)
export const stamp = (value?: string | Date) =>
  value ? localTime(new Date(value)).replace('T', ' ') : '未定'
const shifted = (d: Date, h: number) => new Date(d.getTime() + Math.round(h * 3600000))
export const scheduled = (p: Plan) =>
  p.started && p.hours != null ? shifted(new Date(p.started), p.hours) : undefined

export function timeline(item: Item) {
  const p = planOf(item)
  const planned = item.date && item.time ? new Date(item.date + 'T' + item.time) : undefined
  const collectAt = scheduled(p) ?? (planned && p.hours != null ? shifted(planned, p.hours) : undefined)
  const fixed = (p.resources ?? [])
    .filter((r) => !r.optional && r.booking === 'confirmed' && r.slot && r.proof?.trim())
    .map((r) => r.slot!)
  if (p.target) fixed.push(p.target)
  const target = fixed.length ? new Date(fixed.sort()[0]) : undefined
  const latest = target ? shifted(target, -(p.buffer ?? 0)) : undefined
  const startBy = latest && p.hours != null ? shifted(latest, -p.hours) : undefined
  const effective = p.collected ? new Date(p.collected) : collectAt
  return { collectAt, target, latest, startBy, conflict: !!(effective && latest && effective > latest) }
}

export function milestones(item: Item) {
  const p = planOf(item)
  const events: { date: string; time: string; title: string }[] = []
  if (item.deleted || item.status === 'done') return events
  const add = (d: Date, title: string) => events.push({ date: day(d), time: clock(d), title })
  const { collectAt, target, startBy } = timeline(item)
  if (collectAt && !p.collected) add(collectAt, p.started ? '待收样' : '计划收样')
  if (!p.started && startBy && !item.time) add(startBy, '最晚开始')
  if (
    target &&
    p.target &&
    !(p.resources || []).some((r) => r.slot === p.target && r.booking === 'confirmed')
  )
    add(new Date(p.target), '目标操作')
  for (const r of p.resources || []) {
    if (r.booking === 'confirmed' && r.proof?.trim() && r.slot) add(new Date(r.slot), '预约 · ' + label(r))
  }
  return events
}

function cycle(item: Item, items: Item[]) {
  const byId = new Map(items.map((i) => [i.id, i]))
  byId.set(item.id, item)
  const path: Item[] = []
  const visited = new Set<string>()
  function visit(id: string): string {
    const current = byId.get(id)
    if (!current || visited.has(id)) return ''
    const start = path.findIndex((i) => i.id === id)
    if (start >= 0)
      return '循环依赖 · ' + [...path.slice(start), current].map((i) => i.title || '当前记录').join(' → ')
    path.push(current)
    for (const dep of planOf(current).needs ?? []) {
      const problem = visit(dep.id)
      if (problem) return problem
    }
    path.pop()
    visited.add(id)
    return ''
  }
  return visit(item.id)
}

export function dependency(dep: Requirement, items: Item[]): string {
  const linked = items.find((i) => i.id === dep.id && !i.deleted)
  if (!linked) return '前置记录缺失'
  const p = planOf(linked)
  if (dep.gate === 'collected') return p.collected ? '' : '待确认实际收样'
  if (dep.gate === 'complete') return whole(p) ? '' : linked.date ? '待收齐' : '交付日未定'
  if (dep.gate === 'partial') return p.receipts?.length ? '' : '待首批结果'
  return linked.status === 'done' ? '' : '待完成'
}

const round = (n: number) => Math.round(n * 1e9) / 1e9
export function amounts(r: Resource) {
  const remaining = r.need == null ? undefined : Math.max(0, round(r.need - (r.used ?? 0)))
  const available = r.stock == null ? undefined : Math.max(0, round(r.stock - (r.heldElsewhere ?? 0)))
  const missing =
    remaining == null || available == null ? undefined : Math.max(0, round(remaining - available))
  return { remaining, available, missing }
}

export function movement(
  r: Resource,
  action: '申领' | '发货' | '到货' | '预留' | '领用' | '释放' | '退回',
  amount: number,
  now = new Date(),
): Resource {
  if (!r.unit?.trim() || !Number.isFinite(amount) || amount <= 0 || round(amount) === 0)
    throw Error('请填写单位和正数数量')
  const { available, remaining } = amounts(r)
  const { transit = 0, held = 0, used = 0 } = r
  const next: Resource = {
    ...r,
    checked: undefined,
    journal: [...(r.journal ?? []), { at: now.toISOString(), action, amount, unit: r.unit, lot: r.lot }],
  }
  if (action === '发货') next.transit = round(transit + amount)
  if (action === '到货') {
    if (amount > transit) throw Error('到货超过在途数量，请先登记发货')
    if (r.stock == null) throw Error('请先核对现存量')
    next.transit = round(transit - amount)
    next.stock = round(r.stock + amount)
  }
  if (action === '预留') {
    if (remaining == null || available == null || round(amount + held) > Math.min(remaining, available))
      throw Error('请核对剩余需求和可用量')
    next.held = round(held + amount)
  }
  if (action === '释放') {
    if (amount > held) throw Error('超过本次预留量')
    next.held = round(held - amount)
  }
  if (action === '领用') {
    if (r.stock == null || available == null || amount > available) throw Error('可用量不足或现存量未核对')
    next.stock = round(r.stock - amount)
    next.used = round(used + amount)
    next.held = Math.max(0, round(held - amount))
  }
  if (action === '退回') {
    if (r.stock == null || amount > used) throw Error('请核对现存量和已领用量')
    next.stock = round(r.stock + amount)
    next.used = round(used - amount)
  }
  return next
}

export function resourceProblem(r: Resource, item: Item, items: Item[], now = new Date()) {
  const actual = planOf(item).started
  const useOn = actual ? day(new Date(actual)) : item.date || day(now)
  if (r.expires && r.expires < useOn) return '使用时已过期'
  const { remaining, available, missing } = amounts(r)
  if (r.need != null && !r.unit?.trim()) return '待填单位'
  if (r.need != null && remaining && available == null) return '待核现存量'
  if (missing) return '缺 ' + missing + ' ' + (r.unit || '')
  if (r.booking === 'cancelled') return '预约已取消'
  if (r.booking === 'down') return '设备停机'
  if ((r.slot || r.booking) && (!r.slot || r.booking !== 'confirmed' || !r.proof?.trim())) return '预约待确认'
  if (r.slot && r.until && r.until <= r.slot) return '结束应晚于开始'
  if (r.booking === 'confirmed' && r.slot && r.name?.trim()) {
    const clashes = items.some(
      (i) =>
        i.id !== item.id &&
        !i.deleted &&
        i.status !== 'done' &&
        planOf(i).resources?.some(
          (v) =>
            v.booking === 'confirmed' &&
            v.slot &&
            v.name?.trim() === r.name!.trim() &&
            (v.slot === r.slot || (v.slot < (r.until || r.slot!) && r.slot! < (v.until || v.slot))),
        ),
    )
    if (clashes) return '同名机时重叠，待核对'
  }
  return ''
}

export function inspectDataset(req: DatasetRequirement, item: Item, items: Item[], now = new Date()) {
  const current = items.find(
    (x) => x.id === req.id && x.kind === 'dataset' && x.projectId === item.projectId && !x.deleted,
  )
  const today = day(now)
  const warnings: string[] = []
  if (!current) warnings.push('数据集已移除或归属变化，待复核')
  else if (current.rev !== req.rev) warnings.push('版本变更 v' + req.rev + ' → v' + current.rev + '，待复核')
  if (req.expires) {
    if (req.expires < today) warnings.push('许可已到期，待复核')
    else if (item.date && item.date > req.expires) warnings.push('计划日期超出许可有效期，待复核')
  }
  return { current, warning: warnings.join(' · ') }
}

export function datasetBlocker(item: Item, items: Item[], now = new Date()): string {
  for (const req of planOf(item).inputs || []) {
    const { current, warning } = inspectDataset(req, item, items, now)
    if (warning) return (current?.title || req.title) + ' · ' + warning
  }
  return ''
}

function blocker(item: Item, items: Item[], now: Date) {
  const p = planOf(item)
  for (const dep of p.needs || []) {
    const message = dependency(dep, items)
    if (message) return message + ' · ' + (items.find((i) => i.id === dep.id)?.title ?? '前置项')
  }
  for (const r of p.resources || []) {
    if (r.optional) continue
    const problem = resourceProblem(r, item, items, now)
    if (problem || !r.checked) return label(r) + ' · ' + (problem || '待核对')
  }
  return ''
}

export function planningHint(item: Item, items: Item[], now = new Date()): string {
  if(item.checklist?.length) return '准备 '+item.checklist.filter((t:any)=>t.done).length+' / '+item.checklist.length
  if (item.status === 'done') return ''
  const pending = datasetBlocker(item, items, now)
  if (pending) return pending
  const p = planOf(item)
  if (item.kind === 'delivery' && !whole(p) && (p.sent || p.receipts?.length)) {
    const partial = p.receipts?.length ? '部分到件 · ' : ''
    if (item.date && item.date < day(now)) return partial + '交付逾期'
    if (item.follow && item.follow <= day(now)) return partial + '待跟进'
    return partial + (item.date ? '等待交付' : '交付日未定')
  }
  const { collectAt, conflict, latest, startBy } = timeline(item)
  if (conflict && !p.collected) return '时间冲突 · 最晚收样 ' + stamp(latest)
  if (p.started && !p.collected && collectAt && collectAt <= now) return '待收样 · ' + stamp(collectAt)
  const blocked = blocker(item, items, now)
  if (blocked) return blocked
  if (p.collected) return '已收样 · ' + stamp(p.collected)
  if (p.started && collectAt) return '收样 · ' + stamp(collectAt)
  if (!p.started && startBy) return '最晚开始 · ' + stamp(startBy)
  return p.resources?.length || p.inputs?.length ? '已核对' : ''
}

export function followUp(item: Item, note = '', days?: number, now = new Date()): Item {
  const p = planOf(item)
  if (whole(p)) return item
  const interval = days ?? p.intervalDays
  let follow: string | undefined
  if (interval && Number.isInteger(interval) && interval > 0 && interval <= 36500) {
    const next = new Date(now)
    next.setDate(next.getDate() + interval)
    follow = day(next)
  }
  const contacts = [
    ...(p.contacts ?? []),
    { at: now.toISOString(), note: note.trim(), due: item.date, next: follow },
  ]
  return { ...item, follow, plan: { ...p, contacts } }
}

export function receive(item: Item, full: boolean, note: string, now = new Date()): Item {
  const p = planOf(item)
  if (whole(p)) return item
  const seen = new Set((p.receipts || []).flatMap((r) => r.files.map((f) => f.hash)))
  const files = (item.files ?? [])
    .filter((f) => !seen.has(f.hash))
    .map((f) => ({ hash: f.hash, name: f.name }))
  if (!files.length && !note.trim()) throw Error('请附上新文件或填写本次到件说明')
  const receipts = [...(p.receipts ?? []), { at: now.toISOString(), full, note: note.trim(), files }]
  return {
    ...item,
    plan: { ...p, receipts, qcId: p.qcId || crypto.randomUUID() },
    follow: full ? undefined : item.follow,
    status: full ? 'done' : 'waiting',
  }
}

export function repeatItem(item: Item): Item {
  const p = planOf(item)
  const resources = p.resources?.map((r) => ({
    id: crypto.randomUUID(),
    category: r.category,
    name: r.name,
    optional: r.optional,
    spec: r.spec,
    unit: r.unit,
    need: r.need,
    location: r.location,
  }))
  const plan: Plan = {
    resources,
    hours: p.hours,
    buffer: p.buffer,
    platform: p.platform,
    intervalDays: p.intervalDays,
  }
  return {
    ...makeItem(item.kind, item.title, item.projectId),
    plan,
    repeatOf: item.id,
    activity:item.activity,
    checklist:item.checklist?.map((c:any)=>({id:crypto.randomUUID(),text:c.text,asset:c.asset,note:c.note})),
    origin: refOf(item),
    methodId: item.methodId,
    status: 'todo',
  }
}

export function validatePlan(item: Item, items: Item[], now = new Date()) {
  if (item.deleted) return ''
  const p = planOf(item)
  if (item.kind === 'run' && !item.rev && item.analysisId) {
    const owner = items.find((x) => x.id === item.analysisId && !x.deleted)
    if (owner) return datasetBlocker(owner, items, now)
  }
  if (p.inputs?.length) {
    const old = items.find((x) => x.id === item.id)
    const wasUnderway =
      old?.status === 'doing' || old?.status === 'done' || !!planOf(old).started || !!planOf(old).sent
    if (!wasUnderway && (item.status === 'doing' || item.status === 'done' || p.started || p.sent)) {
      const issue = datasetBlocker(item, items, now)
      if (issue) return issue
    }
  }
  if (p.needs?.length) {
    const issue = cycle(item, items)
    if (issue) return issue
  }
  if (p.hours != null && (!(p.hours > 0) || !Number.isFinite(p.hours) || p.hours > 876600))
    return '等待时长需为正数且在 100 年内'
  if (p.buffer != null && (!(p.buffer >= 0) || !Number.isFinite(p.buffer) || p.buffer > 876600))
    return '预留时长超出范围'
  if (
    p.intervalDays != null &&
    (!Number.isInteger(p.intervalDays) || p.intervalDays < 1 || p.intervalDays > 36500)
  )
    return '跟进间隔需为 1 至 36500 的整数天'
  for (const r of p.resources || []) {
    if (
      [r.need, r.stock, r.transit, r.heldElsewhere, r.held, r.used].some(
        (v) => v != null && (!Number.isFinite(v) || v < 0),
      )
    )
      return label(r) + ' · 数量应为非负数'
    if (r.slot && r.until && r.slot >= r.until) return label(r) + ' · 请检查时段'
    if (r.booking === 'confirmed' && (!r.proof?.trim() || !r.slot))
      return label(r) + ' · 请填写时段和预约凭据后再确认'
    if (r.stock != null && round((r.heldElsewhere || 0) + (r.held || 0)) > r.stock)
      return label(r) + ' · 预留量超过现存量'
  }
  const original = items.find((i) => i.id === item.id)
  if (item.kind === 'delivery') {
    if (whole(p) && item.follow) return '完整到件后请清除跟进日期'
    if (!whole(p) && item.status === 'done' && (p.sent || p.receipts?.length))
      return '请从送测记录中确认结果已收齐'
  }
  if (p.collected && (!p.started || p.collected < p.started)) return '实际收样时间需在开始之后'
  if (item.status === 'done' && p.started && p.hours && !p.collected) return '请先确认实际收样'
  if ((item.status === 'doing' || item.status === 'done') && item.status !== original?.status) {
    for (const dep of p.needs || []) {
      const problem = dependency(dep, items)
      if (problem) return problem + ' · 请核对前置依赖'
    }
  }
  return ''
}

export function prepareSave(item: Item, items: Item[], now = new Date()): Item[] {
  const issue = validatePlan(item, items, now)
  if (issue) throw Error(issue)
  if (item.deleted) return [item]
  const original = items.find((i) => i.id === item.id)
  const p = planOf(item)
  const resources = p.resources?.map((r) => {
    const { remaining } = amounts(r)
    const keep = item.status === 'done' ? 0 : (remaining ?? 0)
    const toRelease = round((r.held ?? 0) - keep)
    const previous = planOf(original).resources?.find((v) => v.id === r.id)
    const changedDate = original && item.date !== original.date && previous?.checked === r.checked
    const row = toRelease > 0 ? movement(r, '释放', toRelease, now) : r
    if (row.checked && (changedDate || resourceProblem(row, item, items, now)))
      return { ...row, checked: undefined }
    return row
  })
  const hasChange = item.kind === 'delivery' && original && original.date !== item.date
  const promises = hasChange
    ? [...(p.promises ?? []), { at: now.toISOString(), old: original.date, date: item.date }]
    : p.promises
  const saved = resources || hasChange ? { ...item, plan: { ...p, resources, promises } } : item
  if (
    item.kind !== 'delivery' ||
    !p.receipts?.length ||
    !p.qcId ||
    planOf(original).qcId === p.qcId ||
    items.some((i) => i.id === p.qcId || i.qcFor === item.id)
  )
    return [saved]
  const qc: Item = {
    ...makeItem('task', '质控 · ' + item.title, item.projectId),
    id: p.qcId,
    status: 'todo',
    qcFor: item.id,
    origin: { ...refOf(item), rev: item.rev + 1 },
    date: day(now),
  }
  return [saved, qc]
}
