import { Select } from '../Select'
import { useState, type ReactNode } from 'react'
import {
  AlarmClock,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardList,
  Clock3,
  Database,
  Link2,
  PackageCheck,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { Item } from '../model'
import { DateInput } from '../DateInput'
import {
  amounts,
  datasetBlocker,
  inspectDataset,
  dependency,
  followUp,
  label,
  localTime,
  movement,
  planOf,
  receive,
  resourceProblem,
  scheduled,
  stamp,
  timeline,
  validatePlan,
  whole,
  type Gate,
  type DatasetRequirement,
  type Plan,
  type Resource,
} from './rules'
import './planning.css'
export { repeatItem, planningHint, validatePlan, prepareSave, milestones, followUp } from './rules'

type Props = { item: Item; items: Item[]; onChange: (patch: Partial<Item>) => void }
type Bound = Props & { p: Plan; change: (patch: Partial<Plan>) => void }
const numeral = (s: string) => (s === '' ? undefined : Number(s))
const instant = () => new Date().toISOString()

function Field({
  title,
  value,
  type = 'text',
  placeholder,
  disabled,
  onChange,
}: {
  title: string
  value?: string | number
  type?: 'text' | 'number' | 'date' | 'datetime-local'
  placeholder?: string
  disabled?: boolean
  onChange: (s: string) => void
}) {
  const Input = type === 'date' || type === 'datetime-local' ? DateInput : 'input'
  return (
    <label className="pl-field">
      <span>{title}</span>
      <Input
        type={type}
        value={value ?? ''}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  )
}

function Heading({ icon, children, extra }: { icon: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="pl-heading">
      <b>
        {icon}
        {children}
      </b>
      {extra}
    </div>
  )
}

function Ledger({ r, patch }: { r: Resource; patch: (patch: Partial<Resource>) => void }) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const { remaining, available, missing } = amounts(r)
  const apply = (action: Parameters<typeof movement>[1]) => {
    try {
      patch(movement(r, action, Number(amount)))
      setAmount('')
      setError('')
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <>
      <div className="pl-grid">
        <Field title="规格" value={r.spec} onChange={(spec) => patch({ spec })} />
        <Field title="批号" value={r.lot} onChange={(lot) => patch({ lot })} />
        <Field title="有效至" type="date" value={r.expires} onChange={(expires) => patch({ expires })} />
      </div>
      <div className="pl-grid">
        <Field title="需要量" type="number" value={r.need} onChange={(n) => patch({ need: numeral(n) })} />
        <Field
          title="单位"
          value={r.unit}
          disabled={!!r.journal?.length}
          onChange={(unit) => patch({ unit })}
        />
        <Field title="现存量" type="number" value={r.stock} onChange={(n) => patch({ stock: numeral(n) })} />
        <Field
          title="其他预留"
          type="number"
          placeholder="未登记"
          value={r.heldElsewhere}
          onChange={(n) => patch({ heldElsewhere: numeral(n) })}
        />
      </div>
      <div className="pl-wrap pl-numbers">
        <b className={missing ? 'pl-attn' : 'pl-good'}>
          {missing ? '缺 ' + missing : '可用 ' + (available ?? '未核')} {r.unit}
        </b>
        {remaining != null && <span>待领 {remaining}</span>}
        <span>本次预留 {r.held ?? 0}</span>
        <span>已领用 {r.used ?? 0}</span>
        <span>在途 {r.transit ?? 0}</span>
      </div>
      <details className="pl-log" open={error ? true : undefined}>
        <summary>登记出入与预留{r.journal?.length ? ' · ' + r.journal.length : ''}</summary>
        <p>仅更新本行台账。其他任务的预留请手动核对，申领与发货均不计入现存量。</p>
        <div className="pl-wrap">
          <input
            className="pl-amount"
            type="number"
            step="any"
            min="0"
            placeholder="数量"
            aria-label="登记数量"
            value={amount}
            onChange={(e) => setAmount(e.currentTarget.value)}
          />
          {(['申领', '发货', '到货', '预留', '领用', '释放', '退回'] as const).map((action) => (
            <button key={action} type="button" className="pl-small" onClick={() => apply(action)}>
              {action}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="pl-attn">
            {error}
          </p>
        )}
        {!!r.journal?.length && (
          <ol>
            {r.journal
              .slice()
              .reverse()
              .map((entry, i) => (
                <li key={i}>
                  {stamp(entry.at)}　{entry.action} {entry.amount} {entry.unit}　{entry.lot}
                </li>
              ))}
          </ol>
        )}
      </details>
    </>
  )
}

function Appointment({ r, patch }: { r: Resource; patch: (patch: Partial<Resource>) => void }) {
  return (
    <>
      <div className="pl-grid">
        <Field
          title="预约开始"
          type="datetime-local"
          value={r.slot}
          onChange={(slot) => patch({ slot, booking: slot ? 'requested' : undefined, proof: '' })}
        />
        <Field
          title="预约结束"
          type="datetime-local"
          value={r.until}
          onChange={(until) => patch({ until, booking: r.slot ? 'requested' : undefined, proof: '' })}
        />
      </div>
      <div className="pl-grid">
        <label className="pl-field">
          <span>实际状态</span>
          <Select
            value={r.booking ?? ''}
            onChange={(e) => patch({ booking: (e.currentTarget.value as Resource['booking']) || undefined })}
          >
            <option value="">尚未登记</option>
            <option value="requested">已申请</option>
            <option value="confirmed">已确认</option>
            <option value="cancelled">已取消</option>
            <option value="down">停机</option>
          </Select>
        </label>
        <Field
          title="确认凭据"
          placeholder="预约号或确认人"
          value={r.proof}
          onChange={(proof) => patch({ proof })}
        />
      </div>
      <p>手动登记。确认后的预约固定在周历中，调整等待时长将保留该时段。</p>
    </>
  )
}

function Resources({ item, items, p, change }: Bound) {
  const resources = p.resources ?? []
  const [opened, setOpened] = useState('')
  const apply = (r: Resource, patch: Partial<Resource>) =>
    change({ resources: resources.map((v) => (v.id === r.id ? { ...r, checked: undefined, ...patch } : v)) })
  const add = () => {
    const id = crypto.randomUUID()
    change({ resources: [...resources, { id, category: '其他' }] })
    setOpened(id)
  }
  const ready = (r: Resource) => !!r.checked && !resourceProblem(r, item, items)
  return (
    <section>
      <Heading
        icon={<ClipboardList size={17} />}
        extra={
          <button type="button" className="pl-small" onClick={add}>
            <Plus size={15} />
            添加
          </button>
        }
      >
        准备{' '}
        {p.resources?.length ? (
          <span className="pl-caption">
            {resources.filter(ready).length} / {resources.length}
          </span>
        ) : null}
      </Heading>
      {resources.map((r) => {
        const problem = resourceProblem(r, item, items)
        const open = opened === r.id
        const checked = ready(r)
        const patch = (update: Partial<Resource>) => apply(r, update)
        const locked = !!r.journal?.length
        return (
          <div className={'pl-resource' + (open ? ' is-open' : '')} key={r.id}>
            <div className="pl-checkrow">
              <button
                type="button"
                className={'pl-toggle' + (checked ? ' pl-good' : '')}
                aria-pressed={checked}
                aria-label={'核对' + label(r)}
                onClick={() => {
                  if (problem) setOpened(r.id)
                  else patch({ checked: checked ? undefined : instant() })
                }}
              >
                {checked ? <CheckCircle2 size={19} /> : <Circle size={19} />}
              </button>
              <button
                type="button"
                className="pl-expand"
                onClick={() => setOpened(open ? '' : r.id)}
                aria-expanded={open}
              >
                <b>
                  {label(r)}
                  {r.optional ? '（可选）' : ''}
                </b>
                <span className={problem ? 'pl-attn' : checked ? 'pl-good' : ''}>
                  {problem ||
                    (checked ? r.location || '已核对' : r.slot ? r.slot.replace('T', ' ') : '待核对')}
                </span>
                <ChevronDown size={15} />
              </button>
            </div>
            {open && (
              <div className="pl-details">
                <div className="pl-grid">
                  <label className="pl-field">
                    <span>类别</span>
                    <Select
                      value={r.category}
                      disabled={locked || !!r.slot}
                      onChange={(e) => patch({ category: e.currentTarget.value })}
                    >
                      {['试剂', '耗材', '仪器', '其他'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </Select>
                  </label>
                  <Field
                    title="名称"
                    value={r.name}
                    placeholder={r.category}
                    onChange={(name) => patch({ name })}
                  />
                  <Field title="位置" value={r.location} onChange={(location) => patch({ location })} />
                </div>
                {r.category === '仪器' ? <Appointment r={r} patch={patch} /> : <Ledger r={r} patch={patch} />}
                <div className="pl-wrap pl-end">
                  <label className="pl-option">
                    <input
                      type="checkbox"
                      checked={!!r.optional}
                      onChange={(e) => patch({ optional: e.currentTarget.checked })}
                    />
                    可选
                  </label>
                  {r.checked && <span className="pl-caption">{stamp(r.checked)} 核对</span>}
                  {!locked && (
                    <button
                      type="button"
                      className="pl-remove"
                      onClick={() => {
                        change({ resources: resources.filter((v) => v.id !== r.id) })
                        setOpened('')
                      }}
                    >
                      <Trash2 size={14} />
                      移除
                    </button>
                  )}
                  {!checked && (
                    <button
                      type="button"
                      className="pl-small"
                      disabled={!!problem}
                      onClick={() => {
                        patch({ checked: instant() })
                        setOpened('')
                      }}
                    >
                      <Check size={14} />
                      确认备齐
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}

function Timer({ item, items, p, change, onChange }: Bound) {
  const { collectAt, latest, startBy, conflict } = timeline(item)
  const previous = planOf(items.find((i) => i.id === item.id))
  const old = scheduled(previous)
  const delta = old && collectAt ? Math.round((collectAt.getTime() - old.getTime()) / 36000) / 100 : 0
  const [manual, setManual] = useState('')
  const [error, setError] = useState('')
  const choose = (start: boolean) => {
    const now = new Date()
    const d = manual ? new Date(manual) : now
    if (!Number.isFinite(+d) || d > now || (p.started && d < new Date(p.started))) {
      setError('请填写已经发生且不早于实际开始的时间')
      return
    }
    if (start) {
      const dataProblem = datasetBlocker(item, items)
      if (dataProblem) {
        setError(dataProblem)
        return
      }
      const blocked = p.needs?.find((dep) => dependency(dep, items))
      if (blocked) {
        setError('请先核对前置依赖')
        return
      }
      const missing = p.resources?.find(
        (r) =>
          !r.optional &&
          (!r.checked || resourceProblem(r, { ...item, plan: { ...p, started: d.toISOString() } }, items)),
      )
      if (missing) {
        setError('请先核对' + label(missing))
        return
      }
      onChange({ plan: { ...p, started: d.toISOString() }, status: p.hours ? 'waiting' : 'doing' })
    } else {
      onChange({ plan: { ...p, collected: d.toISOString() }, status: 'doing' })
    }
    setManual('')
    setError('')
  }
  return (
    <section>
      <Heading icon={<AlarmClock size={17} />}>计时与倒排</Heading>
      {p.started && (
        <div className="pl-fact">
          <Clock3 size={15} />
          实际开始　{stamp(p.started)}
        </div>
      )}
      <div className="pl-grid">
        <Field
          title="总等待（小时）"
          type="number"
          value={p.hours}
          disabled={!!p.collected}
          onChange={(v) => change({ hours: numeral(v) })}
        />
        <Field
          title="收样后预留（小时）"
          type="number"
          value={p.buffer}
          onChange={(v) => change({ buffer: numeral(v) })}
        />
        <Field
          title="目标操作"
          type="datetime-local"
          value={p.target}
          onChange={(target) => change({ target })}
        />
      </div>
      {(collectAt || latest || p.collected) && (
        <div className={'pl-times' + (conflict ? ' pl-warning' : '')}>
          {collectAt && (
            <div>
              <span>{p.started && collectAt <= new Date() && !p.collected ? '待收样' : '预计收样'}</span>
              <b>{stamp(collectAt)}</b>
            </div>
          )}
          {delta !== 0 && (
            <div>
              <span>原计划 {stamp(old)}</span>
              <b>
                {delta > 0 ? '顺延' : '提前'} {Math.abs(delta)} 小时
              </b>
            </div>
          )}
          {latest && (
            <div>
              <span>{conflict ? '时间冲突 · ' : ''}最晚收样</span>
              <b>{stamp(latest)}</b>
            </div>
          )}
          {startBy && !p.started && (
            <div>
              <span>最晚开始</span>
              <b>{stamp(startBy)}</b>
            </div>
          )}
          {p.collected && (
            <div>
              <span>实际收样</span>
              <b>{stamp(p.collected)}</b>
            </div>
          )}
        </div>
      )}
      {!p.collected && (
        <div className="pl-wrap pl-end">
          <details className="pl-backdate">
            <summary>{manual ? manual.replace('T', ' ') : '补记时间'}</summary>
            <DateInput
              aria-label="实际时间"
              type="datetime-local"
              value={manual}
              max={localTime()}
              onChange={(e) => setManual(e.currentTarget.value)}
            />
          </details>
          <button type="button" className="pl-small" onClick={() => choose(!p.started)}>
            {p.started ? '确认实际收样' : '确认实际开始'}
            <ArrowRight size={14} />
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="pl-attn">
          {error}
        </p>
      )}
    </section>
  )
}

function Delivery({ item, items, p, onChange, change }: Bound) {
  const [when, setWhen] = useState('')
  const [error, setError] = useState('')
  const [action, setAction] = useState<'follow' | 'partial' | 'complete'>('follow')
  const received = whole(p)
  const qc = items.find((v) => v.id === p.qcId)
  const seen = new Set((p.receipts ?? []).flatMap((r) => r.files.map((f) => f.hash)))
  const files = (item.files || []).filter((f) => !seen.has(f.hash))
  const send = () => {
    const now = new Date()
    const d = when ? new Date(when) : now
    if (!Number.isFinite(+d) || d > now) {
      setError('送出时间应为已发生的时间')
      return
    }
    const dataProblem = datasetBlocker(item, items)
    if (dataProblem) {
      setError(dataProblem)
      return
    }
    if (p.needs?.some((dep) => dependency(dep, items))) {
      setError('请先核对前置依赖')
      return
    }
    const follow = item.follow || followUp(item, '', p.intervalDays, d).follow
    onChange({ plan: { ...p, sent: d.toISOString() }, status: 'waiting', follow })
    setError('')
  }
  const log = () => {
    try {
      const current = { ...item, plan: { ...p, response: '' } }
      const next =
        action === 'follow'
          ? followUp(current, p.response)
          : receive(current, action === 'complete', p.response || '')
      onChange({ plan: next.plan, status: next.status, follow: next.follow })
      setError('')
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <section>
      <Heading icon={<PackageCheck size={17} />}>送测与收件</Heading>
      <div className="pl-grid">
        <Field title="平台或联系人" value={p.platform} onChange={(platform) => change({ platform })} />
        {!received && (
          <Field
            title="每隔几天跟进"
            placeholder="按次安排"
            type="number"
            value={p.intervalDays}
            onChange={(n) => change({ intervalDays: numeral(n) })}
          />
        )}
      </div>
      {!p.sent && !received && !p.receipts?.length && (
        <div className="pl-wrap pl-end">
          <details className="pl-backdate">
            <summary>{when ? when.replace('T', ' ') : '补记送出时间'}</summary>
            <DateInput
              aria-label="实际送出时间"
              type="datetime-local"
              value={when}
              max={localTime()}
              onChange={(e) => setWhen(e.currentTarget.value)}
            />
          </details>
          <button type="button" className="pl-small" onClick={send}>
            确认已送出
          </button>
        </div>
      )}
      {p.sent && (
        <div className="pl-fact">
          <Check size={15} />
          {stamp(p.sent)} 已送出
        </div>
      )}
      {!received && (
        <>
          <div className="pl-wrap pl-mode" aria-label="更新进度">
            {(['follow', 'partial', 'complete'] as const).map((v, i) => (
              <button
                type="button"
                aria-pressed={action === v}
                key={v}
                onClick={() => {
                  setAction(v)
                  setError('')
                }}
              >
                {['跟进', '部分到件', '完整到件'][i]}
              </button>
            ))}
          </div>
          <textarea
            aria-label="本次记录"
            rows={2}
            placeholder={action === 'follow' ? '写下回复或联系情况' : '填写到件说明，或在正文添加附件'}
            value={p.response ?? ''}
            onChange={(e) => change({ response: e.currentTarget.value })}
          />
          {action !== 'follow' && !!files.length && <p>将登记附件　{files.map((f) => f.name).join('、')}</p>}
          <div className="pl-wrap pl-end">
            <span className="pl-caption">
              {action === 'follow'
                ? p.intervalDays
                  ? '下次 · ' + followUp(item).follow
                  : '本次跟进后清除当前提醒'
                : (action === 'complete' ? '收齐后停止跟进' : '保留跟进日') +
                  (p.qcId ? '，沿用原质控待办' : '，保存时新建质控待办')}
            </span>
            <button type="button" className="pl-small" onClick={log}>
              {action === 'follow' ? '已跟进' : action === 'partial' ? '登记部分到件' : '确认已收齐'}
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="pl-attn">
          {error}
        </p>
      )}
      {!!p.receipts?.length && (
        <>
          <div className="pl-fact">
            <Check size={15} />
            {received ? '已收齐' : '部分到件'}　
            {qc
              ? qc.status === 'done'
                ? '已完成质控任务'
                : '质控待办理'
              : items.some((i) => i.id === item.id && planOf(i).qcId === p.qcId)
                ? '原质控待办未找到'
                : '保存后创建质控待办'}
          </div>
          <ol>
            {p.receipts
              .slice()
              .reverse()
              .map((r, i) => (
                <li key={i}>
                  {stamp(r.at)}　{r.full ? '收齐' : '部分到件'}　{r.note}{' '}
                  {r.files.map((f) => f.name).join('、')}
                </li>
              ))}
          </ol>
        </>
      )}
      {!!p.contacts?.length && (
        <details className="pl-log">
          <summary>联系记录 · {p.contacts.length}</summary>
          <ol>
            {p.contacts
              .slice()
              .reverse()
              .map((r, i) => (
                <li key={i}>
                  {stamp(r.at)}　{r.note || '已跟进'}　预计交付 {r.due || '未定'}
                  {r.next ? '　跟进 ' + r.next : ''}
                </li>
              ))}
          </ol>
        </details>
      )}
      {!!p.promises?.length && (
        <details className="pl-log">
          <summary>交付日期变更 · {p.promises.length}</summary>
          <ol>
            {p.promises
              .slice()
              .reverse()
              .map((r, i) => (
                <li key={i}>
                  {stamp(r.at)}　{r.old || '未定'} → {r.date || '未定'}
                </li>
              ))}
          </ol>
        </details>
      )}
    </section>
  )
}

function Dependencies({ item, items, p, change }: Bound) {
  const needs = p.needs ?? []
  const choices = items.filter(
    (v) =>
      !v.deleted &&
      !needs.some((n) => n.id === v.id) &&
      v.id !== item.id &&
      v.projectId === item.projectId &&
      ['event', 'delivery', 'experiment', 'task', 'analysis', 'meeting'].includes(v.kind),
  )
  const add = (id: string) => {
    const source = choices.find((v) => v.id === id)
    if (source)
      change({
        needs: [
          ...needs,
          {
            id,
            gate:
              source.kind === 'delivery'
                ? 'complete'
                : ['task','experiment'].includes(source.kind) && planOf(source).hours
                  ? 'collected'
                  : 'done',
          },
        ],
      })
  }
  if (!choices.length && !needs.length) return null
  return (
    <section>
      <Heading icon={<Link2 size={17} />}>前置依赖</Heading>
      {needs.map((dep) => {
        const source = items.find((v) => v.id === dep.id)
        const problem = dependency(dep, items)
        return (
          <div className="pl-dep" key={dep.id}>
            <div>
              <b>{source?.title || '记录已移除'}</b>
              <span className={problem ? 'pl-attn' : 'pl-good'}>{problem || '已满足'}</span>
            </div>
            <Select
              aria-label={'等待条件 ' + source?.title}
              value={dep.gate}
              onChange={(e) =>
                change({
                  needs: needs.map((n) =>
                    n.id === dep.id ? { ...n, gate: e.currentTarget.value as Gate } : n,
                  ),
                })
              }
            >
              <option value="done">任务完成</option>
              {source && ['task','experiment'].includes(source.kind) && <option value="collected">确认收样</option>}
              {source?.kind === 'delivery' && (
                <>
                  <option value="partial">首批到件</option>
                  <option value="complete">完整交付</option>
                </>
              )}
            </Select>
            <button
              type="button"
              className="pl-toggle"
              aria-label={'移除依赖 ' + source?.title}
              onClick={() => change({ needs: needs.filter((n) => n.id !== dep.id) })}
            >
              <X size={15} />
            </button>
          </div>
        )
      })}
      {!!choices.length && (
        <Select aria-label="添加前置依赖" value="" onChange={(e) => add(e.currentTarget.value)}>
          <option value="">选择要等待的活动</option>
          {choices.map((v) => (
            <option value={v.id} key={v.id}>
              {v.title}　{v.date}
            </option>
          ))}
        </Select>
      )}
    </section>
  )
}

function InputVersions({ item, items, p, change }: Bound) {
  const rows = p.inputs || []
  const candidates = items.filter(
    (x) =>
      x.kind === 'dataset' &&
      x.rev > 0 &&
      !x.deleted &&
      x.projectId === item.projectId &&
      !rows.some((r) => r.id === x.id),
  )
  if (!rows.length && !candidates.length) return null
  const replace = (source: DatasetRequirement, patch: Partial<DatasetRequirement>) =>
    change({ inputs: rows.map((r) => (r.id === source.id ? { ...r, ...patch } : r)) })
  function bind(id: string) {
    const next = candidates.find((x) => x.id === id)
    if (next) change({ inputs: [...rows, { id: next.id, title: next.title, rev: next.rev }] })
  }
  return (
    <section>
      <Heading icon={<Database size={17} />}>数据版本与许可</Heading>
      {rows.map((row) => {
        const { current, warning } = inspectDataset(row, item, items)
        return (
          <div className="pl-version" key={row.id}>
            <div className="pl-wrap pl-end">
              <b>
                {row.title} · v{row.rev}
              </b>
              <button
                type="button"
                className="pl-toggle"
                aria-label={'移除数据依赖 ' + row.title}
                onClick={() => change({ inputs: rows.filter((r) => r.id !== row.id) })}
              >
                <X size={15} />
              </button>
            </div>
            <div className="pl-version-fields">
              <Field
                title="许可有效至（可选）"
                type="date"
                value={row.expires}
                onChange={(expires) => replace(row, { expires })}
              />
              <div>
                {warning ? (
                  <p role="status" className="pl-attn">
                    {warning}
                  </p>
                ) : (
                  <span className="pl-caption">已核对版本{!row.expires ? ' · 未设期限' : ''}</span>
                )}
                {current && current.rev !== row.rev && (
                  <button
                    type="button"
                    className="pl-small"
                    onClick={() => replace(row, { rev: current.rev, title: current.title })}
                  >
                    确认使用 v{current.rev}
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })}
      {!!candidates.length && (
        <Select aria-label="关联数据集" value="" onChange={(e) => bind(e.currentTarget.value)}>
          <option value="">关联数据集版本</option>
          {candidates.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} · v{x.rev}
            </option>
          ))}
        </Select>
      )}
    </section>
  )
}

export function Planning(props: Props) {
  const { item, items, onChange } = props
  const p = planOf(item)
  const change = (patch: Partial<Plan>) => onChange({ plan: { ...p, ...patch } })
  const bound = { ...props, p, change }
  const issue = validatePlan(item, items)
  const successors = items.filter((i) => !i.deleted && planOf(i).needs?.some((d) => d.id === item.id))
  const source = items.find((v) => v.id === item.qcFor)
  if (item.kind === 'method') {
    const rows = p.resources || []
    const update = (r: Resource, patch: Partial<Resource>) =>
      change({ resources: rows.map((v) => (v.id === r.id ? { ...r, ...patch } : v)) })
    return (
      <div className="pl-panel">
        <section>
          <Heading
            icon={<ClipboardList size={17} />}
            extra={
              <button
                type="button"
                className="pl-small"
                onClick={() =>
                  change({ resources: [...rows, { id: crypto.randomUUID(), category: '其他' }] })
                }
              >
                <Plus size={14} />
                添加需求
              </button>
            }
          >
            复用清单
          </Heading>
          {rows.map((r) => (
            <div key={r.id} className="pl-resource pl-details is-open">
              <div className="pl-grid">
                <label className="pl-field">
                  <span>类别</span>
                  <Select value={r.category} onChange={(e) => update(r, { category: e.currentTarget.value })}>
                    {['试剂', '耗材', '仪器', '其他'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </Select>
                </label>
                <Field title="名称" value={r.name} onChange={(name) => update(r, { name })} />
                <Field title="规格" value={r.spec} onChange={(spec) => update(r, { spec })} />
              </div>
              <div className="pl-grid">
                <Field title="位置" value={r.location} onChange={(location) => update(r, { location })} />
                <Field
                  title="需要量"
                  type="number"
                  value={r.need}
                  onChange={(n) => update(r, { need: numeral(n) })}
                />
                <Field title="单位" value={r.unit} onChange={(unit) => update(r, { unit })} />
              </div>
              <button
                type="button"
                className="pl-remove"
                onClick={() => change({ resources: rows.filter((v) => v.id !== r.id) })}
              >
                <Trash2 size={14} />
                移除
              </button>
            </div>
          ))}
        </section>
        <section className="pl-grid">
          <Field
            title="总等待（小时）"
            type="number"
            value={p.hours}
            onChange={(n) => change({ hours: numeral(n) })}
          />
          <Field
            title="收样后预留（小时）"
            type="number"
            value={p.buffer}
            onChange={(n) => change({ buffer: numeral(n) })}
          />
        </section>
        {issue && (
          <p role="alert" className="pl-attn">
            {issue}
          </p>
        )}
      </div>
    )
  }
  return (
    <div className="pl-panel">
      {item.kind === 'delivery' && <Delivery {...bound} />}
      {['experiment','task'].includes(item.kind) && (
        <>
          <details open={!!p.resources?.length}><summary>库存与预约</summary><Resources {...bound} /></details>
<details open={!!p.hours||!!p.started}><summary>计时与倒排</summary><Timer {...bound} /></details>
        </>
      )}
      {source && (
        <section>
          <Heading icon={<PackageCheck size={17} />}>到件批次</Heading>
          <ol>
            {planOf(source).receipts?.map((r, i) => (
              <li key={i}>
                {stamp(r.at)}　{r.full ? '收齐' : '部分到件'}　{r.note}{' '}
                {r.files.map((f) => f.name).join('、')}
              </li>
            ))}
          </ol>
        </section>
      )}
      <Dependencies {...bound} />
      <InputVersions {...bound} />
      {item.kind !== 'experiment' &&
        item.kind !== 'delivery' &&
        !p.needs?.length &&
        !source &&
        !items.some(
          (v) =>
            v.id !== item.id &&
            v.projectId === item.projectId &&
            ['event', 'delivery', 'experiment', 'task', 'analysis', 'meeting', 'dataset'].includes(v.kind),
        ) && <p>暂无其他活动。添加同项目活动后，可在此设置前置依赖。</p>}
      {!!successors.length && <p>后续活动　{successors.map((v) => v.title).join('、')}</p>}
      {issue && (
        <p role="alert" className="pl-attn">
          {issue}
        </p>
      )}
    </div>
  )
}
