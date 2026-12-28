import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { makeItem, type Item } from '../../model'
import { Planning } from '../index'
import {
  amounts,
  dependency,
  followUp,
  localTime,
  milestones,
  movement,
  planOf,
  planningHint,
  prepareSave,
  receive,
  repeatItem,
  resourceProblem,
  timeline,
  validatePlan,
  type Resource,
} from '../rules'

const at = (s: string) => new Date(s)
const iso = (s: string) => at(s).toISOString()
const experiment = (plan: Item['plan'] = {}): Item => ({ ...makeItem('experiment', '批次甲'), plan })
const shipment = (): Item => ({
  ...makeItem('delivery', '送测甲'),
  date: '2026-12-28',
  follow: '2026-12-21',
  status: 'waiting',
  plan: { sent: iso('2026-12-14T09:00'), intervalDays: 3 },
})
const fixture: Resource = {
  id: 'b',
  category: '仪器',
  name: '机台',
  slot: '2026-12-25T10:00',
  until: '2026-12-25T11:00',
  booking: 'confirmed',
  proof: '预约票',
}
const supply: Resource = { id: 's', category: '耗材', stock: 4, need: 3, unit: '盒', heldElsewhere: 3 }
describe('时间与依赖', () => {
  it('T01 标题即可独立保存，无日期时不生成日历节点', () => {
    const item = makeItem('experiment', '标题')
    expect(prepareSave(item, [])).toEqual([item])
    expect(milestones(item)).toEqual([])
    expect(planningHint(item, [])).toBe('')
  })
  it('T02/29 真实开始时刻加总时长，保留固定机时并按最早约束倒排', () => {
    const a = experiment({
      started: iso('2026-12-22T16:00'),
      hours: 48,
      buffer: 2,
      resources: [fixture],
      target: '2026-12-28T08:00',
    })
    const b = { ...a, plan: { ...a.plan, hours: 66 } }
    const change = timeline(b)
    expect(change.collectAt!.getTime() - timeline(a).collectAt!.getTime()).toBe(18 * 3600000)
    expect(localTime(change.collectAt)).toBe('2026-12-25T10:00')
    expect(change.conflict).toBe(true)
    expect(localTime(change.latest)).toBe('2026-12-25T08:00')
    expect(localTime(change.startBy)).toBe('2026-12-22T14:00')
    expect(milestones(b)).toContainEqual({ date: '2026-12-25', time: '10:00', title: '预约 · 机台' })
    expect(prepareSave(b, [a])[0].plan.resources[0].slot).toBe('2026-12-25T10:00')
    expect(a.plan.hours).toBe(48)
  })
  it('T03 到期只提醒，下游节点等待实际收样', () => {
    const e = experiment({ started: iso('2026-12-22T16:00'), hours: 48 })
    const task = {
      ...makeItem('task', '下一步'),
      status: 'doing' as const,
      plan: { needs: [{ id: e.id, gate: 'collected' }] },
    }
    expect(planningHint(e, [], at('2026-12-24T16:20'))).toContain('待收样')
    expect(validatePlan(task, [e])).toContain('待确认实际收样')
    expect(validatePlan({ ...e, status: 'done' }, [])).toContain('确认实际收样')
    const confirmed = { ...e, plan: { ...e.plan, collected: iso('2026-12-24T16:40') } }
    expect(validatePlan(task, [confirmed])).toBe('')
    expect(milestones(confirmed)).toEqual([])
  })
  it('T14 未定交付不作完成证据，循环依赖给出完整链条', () => {
    const a = experiment()
    const b: Item = { ...shipment(), date: undefined }
    const c = makeItem('task', '第三项')
    a.plan.needs = [{ id: b.id, gate: 'complete' }]
    expect(planningHint(a, [b])).toContain('交付日未定')
    b.plan.needs = [{ id: c.id, gate: 'done' }]
    c.plan = { needs: [{ id: a.id, gate: 'done' }] }
    expect(() => prepareSave(a, [b, c])).toThrow('批次甲 → 送测甲 → 第三项 → 批次甲')
  })
  it('T29 同名机时重叠需要核对，边界相接允许执行', () => {
    const previous = experiment({ resources: [fixture] })
    const row = experiment()
    expect(resourceProblem({ ...fixture, slot: '2026-12-25T10:55' }, row, [previous])).toContain('重叠')
    expect(
      resourceProblem({ ...fixture, slot: '2026-12-25T11:00', until: '2026-12-25T12:00' }, row, [previous]),
    ).toBe('')
  })
})
describe('送测与收件', () => {
  it('T04 已跟进只记沟通，部分结果保留原承诺与催办', () => {
    const old = shipment()
    const called = followUp(old, '等待', undefined, at('2026-12-21T14:00'))
    expect(called.follow).toBe('2026-12-24')
    expect(called.date).toBe(old.date)
    expect(called.status).toBe('waiting')
    expect(called.plan.contacts[0]).toMatchObject({ due: old.date, note: '等待' })
    const received = receive(called, false, '首件')
    expect(received.status).toBe('waiting')
    expect(received.follow).toBe(called.follow)
    expect(validatePlan({ ...received, status: 'done' }, [])).toContain('收齐')
    expect(planningHint(received, [], at('2026-12-29T12:00'))).toContain('部分到件')
    const [changed] = prepareSave({ ...received, date: '2026-12-30' }, [received])
    expect(changed.plan.promises[0]).toMatchObject({ old: old.date, date: '2026-12-30' })
  })
  it('T05 同文件不能重复登记，收齐取消催办，重试生成同一质控任务 ID', () => {
    const entry = { ...shipment(), files: [{ hash: 'first', name: 'A.csv', size: 23 }] }
    const first = receive(entry, false, '')
    expect(() => receive(first, false, '')).toThrow('新文件')
    const complete = receive(first, true, '核对清单')
    expect(complete.status).toBe('done')
    expect(complete.follow).toBeUndefined()
    expect(complete.plan.receipts[1].files).toHaveLength(0)
    const [saved, task] = prepareSave(complete, [entry])
    expect(task.qcFor).toBe(entry.id)
    expect(prepareSave(complete, [entry])[1].id).toBe(task.id)
    expect(prepareSave(receive(saved, true, '重试'), [saved, task])).toEqual([saved])
  })
  it('T39 首件可开始质控，等待完整交付的分支不释放', () => {
    const first = receive(shipment(), false, '首件')
    const [saved, qc] = prepareSave(first, [])
    expect(qc).toBeDefined()
    expect(dependency({ id: saved.id, gate: 'partial' }, [saved])).toBe('')
    expect(dependency({ id: saved.id, gate: 'complete' }, [saved])).toBe('待收齐')
    expect(prepareSave(receive(saved, true, '收到其余部分'), [saved, qc])).toHaveLength(1)
  })
})
describe('准备与手工台账', () => {
  it('T15 四次独立复做的文字结果互不覆盖，均指向原任务', () => {
    const source = {...makeItem('task','重复校核'),rev:2,body:'第一次记录'}
    const copies: Item[] = Array.from({length:4}, (_,i)=>({...repeatItem(source),body:i===1?'未通过':'通过'}))
    expect(new Set(copies.map(t=>t.id)).size).toBe(4)
    expect(copies.filter(t=>t.body==='未通过')).toHaveLength(1)
    expect(copies.every(t=>t.repeatOf===source.id && t.origin?.id===source.id)).toBe(true)
    expect(source.body).toBe('第一次记录')
  })
  it('T41 已预留扣除一次，在途不冲销缺口，实际到货才释放', () => {
    const requested = movement(supply, '申领', 2)
    expect(requested.transit).toBeUndefined()
    const pending = movement(requested, '发货', 2)
    expect(amounts(pending)).toEqual({ available: 1, remaining: 3, missing: 2 })
    expect(resourceProblem(pending, experiment(), [])).toBe('缺 2 盒')
    expect(() => movement(pending, '预留', 3)).toThrow()
    const arrived = movement(pending, '到货', 2)
    expect(arrived.checked).toBeUndefined()
    const held = movement(arrived, '预留', 3)
    expect(amounts(held).missing).toBe(0)
    expect(() => movement(held, '预留', 1)).toThrow()
  })
  it('T42 复做保留需求与方法，不继承确认、实际结果、批次、凭据和日期', () => {
    const a = experiment({
      resources: [{ ...supply, lot: 'L', checked: 'yes', used: 1 }, fixture],
      hours: 12,
      started: iso('2026-12-21T07:00'),
    })
    a.body = '上次结果'
    a.methodId = 'x'
    a.date = '2026-12-21'
    const b = repeatItem(a)
    expect(b.id).not.toBe(a.id)
    expect(b).toMatchObject({ body: '', methodId: 'x', repeatOf: a.id, status: 'todo' })
    expect(b.date).toBeUndefined()
    expect(b.plan.resources[0].need).toBe(3)
    expect(b.plan.resources[0].lot).toBeUndefined()
    expect(b.plan.resources[0].checked).toBeUndefined()
    expect(b.plan.resources[0].used).toBeUndefined()
    expect(b.plan.resources[1].slot).toBeUndefined()
    expect(b.plan.resources[1].proof).toBeUndefined()
    expect(b.plan.started).toBeUndefined()
    expect(resourceProblem({ ...supply, expires: '2026-12-25' }, { ...b, date: '2026-12-28' }, [])).toContain(
      '过期',
    )
  })
  it('T43 空任务不预置准备分类，人工核对不要求台账，登记机时必须有凭据', () => {
    const row = experiment()
    const html = renderToStaticMarkup(<Planning item={row} items={[]} onChange={() => {}} />)
    expect(html.match(/aria-pressed=/g)??[]).toHaveLength(0)
    expect(planOf(row).resources).toBeUndefined()
    const basic = experiment({ resources: [{ id: 'b', category: '仪器', checked: 'yes' }] })
    expect(planningHint(basic, [])).toBe('已核对')
    expect(validatePlan(experiment({ resources: [{ ...fixture, proof: '' }] }), [])).toContain('凭据')
  })
  it('T44 缩量仅释放未领预留，真实消耗保留，重复保存不回补', () => {
    const stocked = { ...supply, stock: 9 }
    const used = movement(movement(stocked, '预留', 3), '领用', 1)
    expect(used.held).toBe(2)
    const [reduced] = prepareSave(experiment({ resources: [{ ...used, need: 2 }] }), [])
    expect(reduced.plan.resources[0]).toMatchObject({ held: 1, used: 1, stock: 8 })
    const [done] = prepareSave({ ...reduced, status: 'done' }, [reduced])
    expect(done.plan.resources[0]).toMatchObject({ held: 0, used: 1, stock: 8 })
    expect(prepareSave(done, [done])[0]).toEqual(done)
  })
})

describe('T30 数据版本与许可', () => {
  const original: Item = { ...makeItem('dataset', '数据甲', 'p'), rev: 4 }
  const updated = { ...original, rev: 5 }
  const now = at('2026-07-10T17:00')
  const task: Item = {
    ...makeItem('analysis', '工作甲', 'p'),
    rev: 1,
    plan: { inputs: [{ id: original.id, title: original.title, rev: 4, expires: '2026-07-10' }] },
  }
  it('仅拦截依赖换版的未启动活动，重新确认后放行，旧运行保持可读', () => {
    expect(planningHint(task, [original], now)).toBe('已核对')
    expect(planningHint(task, [updated], now)).toContain('版本变更')
    expect(validatePlan({ ...task, status: 'doing' }, [task, updated], now)).toContain('待复核')
    expect(
      validatePlan(
        { ...task, plan: { ...task.plan, started: now.toISOString() }, status: 'waiting' },
        [task, updated],
        now,
      ),
    ).toContain('版本变更')
    const old: Item = {
      ...makeItem('run', '旧版', 'p'),
      rev: 1,
      status: 'done',
      analysisId: task.id,
      run: { source: 'old.csv', points: [{ value: 1 }] },
    }
    const oldBytes = JSON.stringify(old)
    expect(validatePlan(old, [task, updated], now)).toBe('')
    expect(validatePlan({ ...old, id: 'new', rev: 0 }, [task, updated], now)).toContain('待复核')
    const next: Item = {
      ...task,
      status: 'doing',
      plan: { inputs: [{ ...task.plan.inputs[0], rev: updated.rev }] },
    }
    expect(validatePlan(next, [task, updated], now)).toBe('')
    expect(JSON.stringify(old)).toBe(oldBytes)
  })
  it('期限当天有效，过期或预定日越界阻止开工，空日期不推断过期', () => {
    const next = { ...task, status: 'doing' as const }
    expect(validatePlan(next, [original], now)).toBe('')
    expect(validatePlan(next, [original], at('2026-07-11T00:00'))).toContain('许可已到期')
    expect(validatePlan({ ...next, date: '2026-07-16' }, [original], now)).toContain('超出许可')
    expect(
      validatePlan(
        { ...next, plan: { inputs: [{ ...task.plan.inputs[0], expires: '' }] } },
        [original],
        at('2026-07-11T00:00'),
      ),
    ).toBe('')
    expect(validatePlan(next, [{ ...original, projectId: 'other' }], now)).toContain('归属变化')
    expect(validatePlan(next, [{ ...original, deleted: true }], now)).toContain('已移除')
  })
})
