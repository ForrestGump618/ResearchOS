import { Select } from '../Select'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useEmblaCarousel from 'embla-carousel-react'
import { runFacts } from '../results'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileLock2,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { exportText, history, readFile } from '../bridge'
import { labels, refOf, type Item } from '../model'
import type { Actions } from '../types'
import { Head, Modal } from '../ui'
import { Chart } from '../data/Chart'
import { readSheet } from '../data/engine'
import {
  attachments,
  badge,
  candidates,
  directions,
  entries,
  freeze,
  key,
  links,
  packageText,
  panels,
  paperStates,
  pickSource,
  pinned,
  restricted,
  reviewPaper,
  reviewSource,
  revision,
  same,
  scopeNames,
  type Link,
  type Manifest,
  type Panel,
} from './record'
import './evidence.css'
type Base = { item: Item; a: Actions }
type Props = Base & { onChange: (patch: Partial<Item>) => void; openDraft: (item: Item) => void }
type Close = { close: () => void }
const nowText = (d: string) => new Date(d).toLocaleString('zh-CN', { hour12: false })
const options = (map: Record<string, string>) =>
  Object.entries(map).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ))
const all = (a: Actions) => [...a.items, ...a.projects]
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
function ManifestFiles({ files }: { files: Manifest['files'] }) {
  if (!files.length) return null
  return (
    <details className="ev-files">
      <summary>文件清单 · {files.length}</summary>
      {files.map((f, i) => (
        <p key={i}>
          {f.name}　{f.size.toLocaleString()} B<br />
          {f.hash}
        </p>
      ))}
    </details>
  )
}

function Run({ item }: { item: Item }) {
  const run = item.run
  const [raw, setRaw] = useState<{ lines: number[]; rows: string[][]; headers: string[] }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(0)
  const trace = async (lines: number[]) => {
    if (busy) return
    setBusy(true)
    setRaw(undefined)
    setError('')
    try {
      const sheet = readSheet(await readFile(run.source.hash), run.source.name)
      const byLine = new Map(sheet.rows.map((r) => [r.line, r.cells]))
      const rows = lines.map((l) => byLine.get(l))
      if (rows.some((v) => !v)) throw Error('原件行号与旧运行记录不一致')
      setPage(0)
      setRaw({ lines, rows: rows as string[][], headers: sheet.headers })
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!run?.plan || !run?.points || !run?.summary) return null
  return (
    <div className="ev-run">
      <p>
        {run.layer} · {run.engine} · 纳入 {run.summary.used} / {run.summary.total} 行 ·{' '}
        {run.summary.units == null ? '独立单位未定' : '独立单位 ' + run.summary.units}
      </p>
      <Chart plan={run.plan} points={run.points} summary={run.summary} trace={trace} />
      {busy && <p>核对原件…</p>}
      {error && <p role="alert">{error}</p>}
      {raw && (
        <div>
          <div className="ev-row">
            <b>贡献行 · {raw.rows.length}</b>
            {raw.rows.length > 25 && (
              <>
                <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>
                  上一页
                </button>
                <span>
                  {page + 1}/{Math.ceil(raw.rows.length / 25)}
                </span>
                <button
                  type="button"
                  disabled={(page + 1) * 25 >= raw.rows.length}
                  onClick={() => setPage(page + 1)}
                >
                  下一页
                </button>
              </>
            )}
          </div>
          <div className="ev-scroll">
            <table>
              <thead>
                <tr>
                  <th>原行</th>
                  {raw.headers.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {raw.rows.slice(page * 25, (page + 1) * 25).map((row, i) => (
                  <tr key={i}>
                    <th>{raw.lines[page * 25 + i]}</th>
                    {row.map((cell, c) => (
                      <td key={c}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <details>
        <summary>纳排依据与参数</summary>
        <pre>{JSON.stringify({ 配置: run.plan, 质控: run.issues, 警告: run.summary.warnings }, null, 2)}</pre>
      </details>
    </div>
  )
}

function SourceView({ item, a, link, close }: Base & { link: Link } & Close) {
  const [src, set] = useState<Item>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    pinned(item, link, a.items, history)
      .then((x) => {
        if (active) {
          if (x) set(x)
          else setError('未找到匹配的历史版本，或来源已移出当前项目')
        }
      })
      .catch((e) => {
        if (active) setError(errText(e))
      })
    return () => {
      active = false
    }
  }, [a.items, item, link])
  return (
    <Modal label="查看引用版本" cls="ev-modal" onClose={close}>
      <Head title={'引用版本 · v' + link.rev} onClose={close} />
      <div className="ev-content ev-panel">
        {error && <p role="alert">{error}</p>}
        {!src && !error && <p>正在读取历史记录…</p>}
        {src && (
          <>
            <h3>{src.title}</h3>
            <p>
              {[
                labels[src.kind],
                nowText(src.updatedAt),
                badge(src),
                src.doi,
                src.pmid && 'PMID ' + src.pmid,
                src.edition,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {src.hypothesis && <pre>{src.hypothesis}</pre>}
            {src.decisionGap && <p>待决策　{src.decisionGap}</p>}
            {link.location && <p>定位　{link.location}</p>}
            {src.body && <pre>{src.body}</pre>}
            <Run item={src} />
            <ManifestFiles files={attachments(src)} />
            {!src.body && !src.run && !attachments(src).length && <p>此版本仅登记元数据。</p>}
          </>
        )}
      </div>
    </Modal>
  )
}

function ExportDialog({ item, a, close }: Base & Close) {
  const [figures, toggle] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const result = packageText(item, all(a), figures)
  async function save() {
    if (busy || result.blocked || !result.text) return
    setBusy(true)
    setError('')
    try {
      const path = await exportText(
        'manuscript-v' + (item.origin?.rev && item.kind === 'snapshot' ? item.origin.rev : item.rev) + '.md',
        result.text,
        item,
      )
      if (path) {
        toast.success('已导出稿件')
        close()
      }
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal label="导出稿件" cls="ev-modal" onClose={close}>
      <Head title="导出 Markdown" onClose={close} />
      <div className="ev-content ev-panel">
        <div className="ev-row">
          <b>标题与正文</b>
          {panels(item).length > 0 && (
            <label className="ev-check">
              <input type="checkbox" checked={figures} onChange={(e) => toggle(e.target.checked)} />
              附已复核图注
            </label>
          )}
        </div>
        <p>排除　{result.excluded.join('、')}</p>
        {result.blocked ? (
          <p role="alert">{result.blocked}</p>
        ) : (
          <>
            <pre className="ev-copy">{result.text}</pre>
            <p>本机导出 · 请核对隐私与共享范围</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="ev-foot">
        <button type="button" className="btn primary" disabled={!!result.blocked || busy} onClick={save}>
          <Download size={16} />
          确认导出
        </button>
      </div>
    </Modal>
  )
}

function InputStatus({ resource: r }: { resource: Manifest }) {
  const input = r.queryInput
  if (!input) return r.runFacts ? <p>{r.runFacts}</p> : null
  return <div style={{ overflowWrap: 'anywhere' }}>
    <p>原表 {input.title} · v{input.rev} · {input.id}</p>
    <p>SHA-256 {input.hash || '未记录'}</p>
    <p className={input.warning ? 'ev-warn' : ''}>
      {input.warning || '原表记录与指纹匹配，实际复算需核对文件可读性'}
    </p>
  </div>
}

function FreezeDialog({ item, a, close }: Base & Close) {
  const [manifest, set] = useState<Manifest[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const notes = reviewPaper(item, a.items)
  useEffect(() => {
    let active = true
    entries(item, a.items, history)
      .then((x) => {
        if (active) set(x)
      })
      .catch((e) => {
        if (active) setError(errText(e))
      })
    return () => {
      active = false
    }
  }, [item, a.items])
  async function commit() {
    if (busy || !manifest) return
    setBusy(true)
    setError('')
    try {
      const copy = freeze(item, a.items, manifest, restricted(item, all(a)))
      await a.save([copy], '已冻结稿件')
      close()
      a.open({ ...copy, rev: 1 })
    } catch (e) {
      setError(errText(e))
      setBusy(false)
    }
  }
  return (
    <Modal
      label="确认冻结"
      cls="ev-modal"
      onClose={() => {
        if (!busy) close()
      }}
    >
      <Head
        title="预览冻结稿"
        onClose={() => {
          if (!busy) close()
        }}
      />
      <div className="ev-content ev-panel">
        <h3>
          {item.title} · v{item.rev}
        </h3>
        <p>
          {panels(item).length} 个图版　{links(item).length} 条引用
        </p>
        <p>本地只读副本 · 正文、图注、来源与文件清单</p>
        <ManifestFiles files={attachments(item)} />
        {!!notes.length && (
          <div className="ev-notes">
            {notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
        )}
        {manifest?.map((r) => (
          <div className="ev-line" key={key(r)}>
            <b>
              {r.title}　v{r.rev}
            </b>
            {r.missing && <p role="alert">未定位到原版本，保留缺失标记</p>}
            <InputStatus resource={r} />
            <ManifestFiles files={r.files} />
          </div>
        ))}
        {!manifest && !error && <p>核对引用版本…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="ev-foot">
        <button
          type="button"
          className="btn primary"
          disabled={!manifest || busy || !same(item, a.items)}
          onClick={commit}
        >
          <FileLock2 size={16} />
          确认冻结
        </button>
      </div>
    </Modal>
  )
}

function Relations({ item, a, panel, onChange }: { panel?: string; onChange?: Props['onChange'] } & Base) {
  const [focus, setFocus] = useState<Link>()
  const relevant = links(item).filter((l) => l.panel === panel)
  const available = onChange ? candidates(item, a.items, panel) : []
  const replace = (evidence: Link[]) => {
    const next = panel ? panels(item).map((p) => (p.key === panel ? { ...p, checked: false } : p)) : undefined
    if (next) onChange?.({ evidence, panels: next })
    else onChange?.({ evidence })
  }
  const update = (l: Link, patch: Partial<Link>) =>
    replace(links(item).map((v) => (v.key === l.key ? { ...v, ...patch } : v)))
  const add = (id: string) => {
    const x = available.find((v) => v.id === id)
    if (x) replace([...links(item), { ...refOf(x), direction: 'open', key: crypto.randomUUID(), panel }])
  }
  return (
    <>
      {onChange && (
        <Select
          aria-label="添加证据"
          value=""
          onChange={(e) => add(e.currentTarget.value)}
          disabled={!available.length}
        >
          <option value="">{available.length ? '关联已有记录或运行版本' : '暂无可关联的同项目记录'}</option>
          {available.map((x) => (
            <option key={x.id} value={x.id}>
              {labels[x.kind]}　{x.title}　v{x.rev}
            </option>
          ))}
        </Select>
      )}
      {relevant.map((l) => {
        const current = pickSource(item, l, a.items)
        const warnings = reviewSource(item, l, a.items)
        return (
          <div className="ev-line" key={l.key}>
            <div className="ev-row">
              {onChange ? (
                <Select
                  className="ev-stance"
                  aria-label="证据方向"
                  value={l.direction}
                  onChange={(e) => update(l, { direction: e.currentTarget.value as Link['direction'] })}
                >
                  {options(directions)}
                </Select>
              ) : (
                <span>{directions[l.direction]}</span>
              )}
              <button type="button" className="ev-title" onClick={() => setFocus(l)}>
                {l.title} · v{l.rev}
                <ArrowUpRight size={14} />
              </button>
              {onChange && (
                <button
                  type="button"
                  className="ev-icon"
                  aria-label={'移除引用 ' + l.title}
                  onClick={() => replace(links(item).filter((v) => v.key !== l.key))}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            {current?.rev === l.rev && current && runFacts(current) && <p>{runFacts(current)}</p>}
            {!!warnings.length && (
              <div className="ev-warn">
                {warnings.join(' · ')}
                {onChange && current && current.rev > l.rev && (
                  <button
                    type="button"
                    className="ev-button"
                    onClick={() => update(l, { ...refOf(current), direction: 'open' })}
                  >
                    改引 v{current.rev}
                  </button>
                )}
              </div>
            )}
            {onChange ? (
              <div className="ev-grid">
                <input
                  placeholder="页码、图号或原行"
                  aria-label="来源定位"
                  value={l.location || ''}
                  onChange={(e) => update(l, { location: e.currentTarget.value })}
                />
                <input
                  placeholder="依据与局限"
                  aria-label="依据与局限"
                  value={l.reason || ''}
                  onChange={(e) => update(l, { reason: e.currentTarget.value })}
                />
              </div>
            ) : (
              <p>{[l.location, l.reason].filter(Boolean).join(' · ')}</p>
            )}
          </div>
        )
      })}
      {focus &&
        createPortal(
          <SourceView item={item} a={a} link={focus} close={() => setFocus(undefined)} />,
          document.body,
        )}
    </>
  )
}

function PanelEditor({ item, a, onChange }: Props) {
  const [selection, choose] = useState('')
  const list = panels(item)
  const panel = list.find((p) => p.key === selection) || list[0]
  const change = (patch: Partial<Panel>) =>
    onChange({ panels: list.map((p) => (p.key === panel.key ? { ...p, checked: false, ...patch } : p)) })
  const add = () => {
    const key = crypto.randomUUID()
    onChange({ panels: [...list, { key, label: '' }] })
    choose(key)
  }
  const linked = panel ? links(item).filter((l) => l.panel === panel.key) : []
  return (
    <section>
      <div className="ev-row">
        <b>
          <Layers size={16} />
          图版
        </b>
        {list.length > 0 && (
          <span>
            已复核 {list.filter((p) => p.checked).length} / {list.length}
          </span>
        )}
        <button type="button" className="ev-button" onClick={add}>
          <Plus size={15} />
          添加图版
        </button>
      </div>
      {panel && (
        <>
          <div className="ev-tabs">
            {list.map((p, i) => (
              <button type="button" aria-pressed={panel === p} key={p.key} onClick={() => choose(p.key)}>
                {p.label || '图版 ' + (i + 1)}
                {p.checked && <Check size={13} />}
              </button>
            ))}
          </div>
          <div className="ev-grid">
            <input
              placeholder="图号"
              aria-label="图号"
              value={panel.label}
              onChange={(e) => change({ label: e.target.value })}
            />
            <input
              placeholder="正文定位原句"
              aria-label="正文定位原句"
              value={panel.quote || ''}
              onChange={(e) => change({ quote: e.target.value })}
            />
          </div>
          {panel.quote && !item.body.includes(panel.quote) && (
            <p className="ev-warn">正文未匹配，请核对定位原句。</p>
          )}
          <textarea
            rows={2}
            placeholder="图注"
            aria-label="图注"
            value={panel.caption || ''}
            onChange={(e) => change({ caption: e.target.value })}
          />
          <textarea
            rows={2}
            placeholder="独立单位、纳排与方法，或示意图制作方式"
            aria-label="图版口径"
            value={panel.definition || ''}
            onChange={(e) => change({ definition: e.target.value })}
          />
          <Relations item={item} a={a} onChange={onChange} panel={panel.key} />
          <div className="ev-row">
            <label className="ev-check">
              <input
                type="checkbox"
                checked={!!panel.checked}
                disabled={!panel.label.trim() || !panel.caption?.trim() || !linked.length}
                onChange={(e) => change({ checked: e.target.checked })}
              />
              已人工复核
            </label>
            {!linked.length ? (
              <button
                type="button"
                className="ev-icon"
                onClick={() => onChange({ panels: list.filter((p) => p.key !== panel.key) })}
              >
                <Trash2 size={15} />
                移除图版
              </button>
            ) : (
              <span>已关联 {linked.length} 条来源</span>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function PanelArchive({ item, a }: Base) {
  const list = panels(item)
  const [carousel, api] = useEmblaCarousel({ align: 'start', loop: false, duration: 0 })
  const [page, setPage] = useState(0)
  useEffect(() => {
    if (!api) return
    const update = () => setPage(api.selectedScrollSnap())
    api.on('select', update)
    return () => {
      api.off('select', update)
    }
  }, [api])
  if (!list.length) return null
  return (
    <section>
      <div className="ev-row">
        <b>
          <Layers size={16} />
          图版　{page + 1} / {list.length}
        </b>
        <div className="ev-flex">
          <button
            type="button"
            className="ev-icon"
            aria-label="上一个图版"
            disabled={!page}
            onClick={() => api?.scrollPrev()}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="ev-icon"
            aria-label="下一个图版"
            disabled={page + 1 >= list.length}
            onClick={() => api?.scrollNext()}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="ev-track" ref={carousel}>
        <div>
          {list.map((p, i) => (
            <div className="ev-slide" key={p.key} aria-hidden={i !== page}>
              <b>
                {p.label || '未命名图版'} · {p.checked ? '已人工复核' : '待复核'}
              </b>
              <pre>{p.caption || '未写图注'}</pre>
              {p.quote && <p>正文　{p.quote}</p>}
              {p.definition && <p>口径　{p.definition}</p>}
            </div>
          ))}
        </div>
      </div>
      {list[page] && <Relations item={item} a={a} panel={list[page].key} />}
    </section>
  )
}

export function Evidence(props: Props) {
  const { item, a, onChange } = props
  const [popup, show] = useState<'freeze' | 'export'>()
  const saved = same(item, a.items)
  const papers = a.items.filter(
    (o) => o.kind === 'snapshot' && o.origin?.id === item.id && o.projectId === item.projectId && !o.deleted,
  )
  const inbound = a.items.filter(
    (o) =>
      o.id !== item.id &&
      !o.deleted &&
      o.projectId === item.projectId &&
      links(o).some((l) => l.id === item.id),
  )
  const matches =
    item.kind === 'reference'
      ? a.items.filter(
          (o) =>
            !o.deleted &&
            o.kind === 'reference' &&
            o.id !== item.id &&
            item.projectId === o.projectId &&
            ((item.pmid?.trim() && item.pmid.trim() === o.pmid?.trim()) ||
              (item.doi?.trim() && item.doi.trim().toLowerCase() === o.doi?.trim().toLowerCase())),
        )
      : []
  const archived = papers.find((s) => s.origin.rev === item.rev)
  return (
    <div className="ev-panel">
      {item.kind === 'reference' && (
        <section>
          <div className="ev-grid">
            <label>
              可核对范围
              <Select
                value={item.scope || 'unknown'}
                onChange={(e) => onChange({ scope: e.currentTarget.value })}
              >
                {options(scopeNames)}
              </Select>
            </label>
            <label>
              文献版本
              <Select
                value={item.publication || 'unknown'}
                onChange={(e) => onChange({ publication: e.currentTarget.value })}
              >
                {options(paperStates)}
              </Select>
            </label>
          </div>
          <input
            placeholder="版本日期、原文页码或所在位置"
            aria-label="文献定位"
            value={item.edition || ''}
            onChange={(e) => onChange({ edition: e.currentTarget.value })}
          />
          {!!matches.length && <p className="ev-warn">相同标识　{matches.map((x) => x.title).join('、')}</p>}
          {['retracted', 'correction'].includes(item.publication) && (
            <p className="ev-warn">文献状态变更 · 引用待复核</p>
          )}
        </section>
      )}
      {item.kind === 'question' && (
        <section>
          <textarea
            rows={2}
            placeholder="当前解释与备选假设"
            aria-label="当前解释与备选假设"
            value={item.hypothesis || ''}
            onChange={(e) => onChange({ hypothesis: e.currentTarget.value })}
          />
          <input
            placeholder="还有什么要核对？"
            aria-label="还有什么要核对？"
            value={item.decisionGap || ''}
            onChange={(e) => onChange({ decisionGap: e.currentTarget.value })}
          />
        </section>
      )}
      <section>
        <div className="ev-row">
          <b>
            <Link2 size={16} />
            {item.kind === 'paper' ? '正文证据' : '证据与来源'}
          </b>
          {links(item).length > 0 && <span>{links(item).length} 条引用</span>}
        </div>
        <Relations item={item} a={a} onChange={onChange} />
      </section>
      {item.kind === 'paper' && (
        <>
          <PanelEditor {...props} />
          {!!item.round && (
            <section>
              <b>第 {item.round} 轮修回</b>
              <textarea
                rows={4}
                aria-label="审稿意见与回复"
                placeholder="审稿人、意见、回复、补充结果和处理进度"
                value={item.reply || ''}
                onChange={(e) => onChange({ reply: e.currentTarget.value })}
              />
            </section>
          )}
          <section>
            <div className="ev-row">
              {archived ? (
                <button type="button" className="btn" disabled={!saved} onClick={() => a.open(archived)}>
                  <FileLock2 size={15} />
                  查看冻结稿
                </button>
              ) : (
                <button type="button" className="btn" disabled={!saved} onClick={() => show('freeze')}>
                  <FileLock2 size={15} />
                  预览冻结
                </button>
              )}
              <button type="button" className="btn" disabled={!saved} onClick={() => show('export')}>
                <Download size={15} />
                导出稿件
              </button>
            </div>
            {!saved && <p>保存后可冻结或导出</p>}
            {papers.length > 0 && (
              <details>
                <summary>所有冻结稿 · {papers.length}</summary>
                {papers.map((s) => (
                  <button
                    type="button"
                    disabled={!saved}
                    className="ev-title"
                    key={s.id}
                    onClick={() => a.open(s)}
                  >
                    {s.title}
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </details>
            )}
          </section>
        </>
      )}
      {!!inbound.length && (
        <section>
          <b>引用本记录</b>
          {inbound.map((x) => (
            <div className="ev-line" key={x.id}>
              <button type="button" disabled={!saved} className="ev-title" onClick={() => a.open(x)}>
                {x.title}
                <ArrowUpRight size={15} />
              </button>
            </div>
          ))}
        </section>
      )}
      {popup === 'freeze' &&
        createPortal(<FreezeDialog item={item} a={a} close={() => show(undefined)} />, document.body)}
      {popup === 'export' &&
        createPortal(<ExportDialog item={item} a={a} close={() => show(undefined)} />, document.body)}
    </div>
  )
}

export function Frozen({ item, a }: Base) {
  const [show, preview] = useState(false)
  const resources: Manifest[] = item.archive?.resources || []
  return (
    <div className="ev-panel">
      <section>
        <div className="ev-row">
          <b>
            <FileLock2 size={16} />
            只读 · {nowText(item.archive?.at || item.createdAt)}
          </b>
          <div className="ev-flex">
            <button type="button" className="btn" onClick={() => preview(true)}>
              <Download size={16} />
              导出
            </button>
            <button type="button" className="btn primary" onClick={() => a.edit(revision(item))}>
              <RotateCcw size={16} />
              新建修回稿
            </button>
          </div>
        </div>
        <p>
          {[item.journal, item.origin?.title, item.origin?.rev && 'v' + item.origin.rev]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <pre>{item.body || '冻结时未填写正文'}</pre>
        {item.reply && (
          <details>
            <summary>审稿意见与回复</summary>
            <pre>{item.reply}</pre>
          </details>
        )}
        <ManifestFiles files={attachments(item)} />
      </section>
      {links(item).some((l) => !l.panel) && (
        <section>
          <b>正文证据</b>
          <Relations item={item} a={a} />
        </section>
      )}
      <PanelArchive item={item} a={a} />
      {resources.length > 0 && (
        <section>
          <details>
            <summary>来源清单 · {resources.length}</summary>
            {resources.map((r) => (
              <div key={key(r)} className="ev-line">
                <b>
                  {r.title} · v{r.rev}
                </b>
                {r.missing && <p className="ev-warn">冻结时未找到原版本</p>}
                <InputStatus resource={r} />
                <ManifestFiles files={r.files} />
              </div>
            ))}
          </details>
        </section>
      )}
      {!!item.archive?.notes?.length && (
        <details>
          <summary>冻结时的待核对项</summary>
          {item.archive.notes.map((v: string, i: number) => (
            <p key={i}>{v}</p>
          ))}
        </details>
      )}
      {show && createPortal(<ExportDialog item={item} a={a} close={() => preview(false)} />, document.body)}
    </div>
  )
}
