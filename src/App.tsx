import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined,
  Check, ChevronLeft, ChevronRight, ClipboardList, Clock3, Eye, Globe2, LockKeyhole, Plus, Target,
} from 'lucide-react'
import {
  addComment, directions, disciplineLabels, money, privateKey, publish, reasons, revoke,
  seedJournal, shiftDay, summarize, tradingDay, weekStart,
  type Discipline, type Identity, type Instrument, type Journal, type Plan, type PublicContent, type Trade,
} from './model'

const storageKey = 'tradinote.journal.v1'
const pages = [
  { path: 'plan', label: '今日计划', icon: ClipboardList },
  { path: 'journal', label: '交易日志', icon: BookOpen },
  { path: 'weekly', label: '周复盘', icon: ChartNoAxesCombined },
  { path: 'public', label: '公开复盘', icon: Globe2 },
] as const
type Update = (change: (journal: Journal) => Journal) => boolean

function loadJournal(today: string) {
  const stored = localStorage.getItem(storageKey)
  return stored ? JSON.parse(stored) as Journal : seedJournal(today)
}

function getRoute() {
  return location.hash.slice(1).split('/')
}

export function App() {
  const [today, setToday] = useState(() => tradingDay())
  const [journal, setJournal] = useState(() => {
    try {
      return loadJournal(today)
    } catch {
      return seedJournal(today)
    }
  })
  const [archiveDay, setArchiveDay] = useState('')
  const [identity, setIdentity] = useState<Identity>(() => sessionStorage.getItem('tradinote.identity') === 'B' ? 'B' : 'A')
  const [route, setRoute] = useState(getRoute)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) === null) {
        localStorage.setItem(storageKey, JSON.stringify(seedJournal(tradingDay())))
      }
    } catch {
      setNotice('本地存储不可用，修改可能无法保存。')
    }
    const onRoute = () => { setRoute(getRoute()); setNotice('') }
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setJournal(loadJournal(tradingDay()))
    }
    const timer = window.setInterval(() => setToday(tradingDay()), 30_000)
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('storage', onStorage)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const update: Update = change => {
    try {
      const next = change(loadJournal(today))
      localStorage.setItem(storageKey, JSON.stringify(next))
      setJournal(next)
      setNotice('')
      return true
    } catch {
      setNotice('保存失败。请检查浏览器是否允许本地存储。')
      return false
    }
  }

  const page = pages.find(item => item.path === route[0])?.path ?? 'plan'
  const trades = journal.trades.filter(trade => trade.owner === identity)
  const selectedDay = archiveDay || today
  const dayKey = privateKey(identity, selectedDay)
  const archivedDays = Object.keys(journal.plans)
    .filter(key => key.startsWith(identity + ':'))
    .map(key => key.slice(2))
    .filter(day => day !== today)
    .sort((a, b) => b.localeCompare(a))

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href="#plan" className="brand"><span className="brand-icon"><ChartNoAxesCombined size={23} /></span><span>Tradinote<small>交易复盘</small></span></a>
        <nav aria-label="主导航">
          {pages.map(({ path, label, icon: Icon }) => (
            <a key={path} href={'#' + path} aria-current={page === path ? 'page' : undefined}>
              <Icon size={19} /><span>{label}</span>{page === path && <span className="nav-dot" />}
            </a>
          ))}
        </nav>
        <div className="sidebar-footer"><LockKeyhole size={15} /> 数据保存在此浏览器</div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><ChartNoAxesCombined size={19} /> Tradinote</div>
          <span className="top-date"><CalendarDays size={17} /> 美东交易日 <strong>{today}</strong></span>
          <div className="identity"><span>模拟身份</span><div role="group" aria-label="模拟身份">
            {(['A', 'B'] as const).map(item => (
              <button key={item} type="button" aria-pressed={identity === item} onClick={() => {
                sessionStorage.setItem('tradinote.identity', item)
                setIdentity(item)
                setArchiveDay('')
                setNotice('')
              }}>{item}</button>
            ))}
          </div></div>
        </header>
        <main key={identity + page}>
          {notice && <p className="feedback error" role="alert">{notice}</p>}
          {page === 'plan' && <Today key={dayKey} today={selectedDay} plan={journal.plans[dayKey]}
            archive={<label className="archive-picker">计划归档<select value={archiveDay} onChange={event => setArchiveDay(event.target.value)}>
              <option value="">当前交易日</option>{archivedDays.map(day => <option key={day}>{day}</option>)}
            </select></label>}
            trades={trades.filter(trade => trade.day === selectedDay).length}
            save={plan => update(current => ({ ...current, plans: { ...current.plans, [dayKey]: plan } }))} />}
          {page === 'journal' && <JournalPage today={today} owner={identity} trades={trades}
            journal={journal} update={update} />}
          {page === 'weekly' && <Weekly today={today} owner={identity} trades={trades} journal={journal} update={update} />}
          {page === 'public' && <PublicPage key={route[1] ?? 'list'} id={route[1]} owner={identity} journal={journal} update={update} />}
        </main>
      </div>
    </div>
  )
}

function Heading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>
}

function Today({ today, plan, trades, save, archive }: {
  today: string; plan?: Plan; trades: number; save: (plan: Plan) => boolean; archive: ReactNode
}) {
  const [saved, setSaved] = useState(false)
  const [skipped, setSkipped] = useState(plan?.skipped ?? false)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setSaved(save({
      max: Number(data.get('max')), entry: String(data.get('entry')).trim(),
      stop: String(data.get('stop')).trim(), skipped,
    }))
  }

  return <>
    <Heading title="今日计划" description="开盘前先写下交易上限、入场条件和止损规则。" action={archive} />
    <div className="plan-banner">
      <div><span><Clock3 size={16} /> 美东交易日</span><strong>{today}</strong></div>
      <div className="banner-count"><span>今日已记录</span><strong>{trades} <small>笔</small></strong></div>
    </div>
    <div className="plan-layout">
      <form className="card plan-form" onSubmit={submit} onChange={() => setSaved(false)}>
        <div className="section-title"><span className="section-icon"><ClipboardList size={20} /></span><div><h2>盘前规则</h2><p>保存后按美东交易日归档。</p></div></div>
        <label className="max-field">当天最多交易几笔<input name="max" type="number" min="0" step="1" required defaultValue={plan?.max ?? 3} /></label>
        <label>入场规则<textarea name="entry" rows={3} maxLength={500} defaultValue={plan?.entry} placeholder="例如：价格回踩关键位置并确认后才入场" /></label>
        <label>止损规则<textarea name="stop" rows={3} maxLength={500} defaultValue={plan?.stop} placeholder="例如：入场前设好止损，触发后按规则离场" /></label>
        <label className="check-label"><input type="checkbox" checked={skipped} onChange={event => setSkipped(event.target.checked)} /> 今天没交易</label>
        <div className="form-actions"><button className="primary"><Check size={17} /> 保存今日计划</button>{saved && <span className="feedback" role="status">已保存</span>}</div>
      </form>
      <aside className="side-stack">
        <section className="card side-card">
          <span className="section-icon"><Target size={20} /></span>
          <h2>今日进度</h2>
          <div className="side-count">{trades}<span> / {plan?.max ?? '—'} 笔</span></div>
          <p>{plan?.skipped ? '已标记今天没交易' : plan ? '今日计划已保存' : '尚未保存今日计划'}</p>
          <a className="text-link" href="#journal">打开交易日志 <ArrowRight size={16} /></a>
        </section>
        <section className="card note-card"><Clock3 size={19} /><div><h2>按纽约时间归档</h2><p>北京时间过了零点，同一美股交易时段仍归到同一个美东交易日。</p></div></section>
      </aside>
    </div>
  </>
}

function TradeForm({ trade, today, save, cancel }: {
  trade?: Trade; today: string; save: (fields: Omit<Trade, 'id' | 'owner'>) => void; cancel: () => void
}) {
  const [instrument, setInstrument] = useState<Instrument>(trade?.instrument ?? '股票')
  const [discipline, setDiscipline] = useState<Discipline>(trade?.discipline ?? 'unplanned')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    save({
      symbol: String(data.get('symbol')).trim().toUpperCase(), day: String(data.get('day')),
      instrument, direction: String(data.get('direction')), pnl: Math.round(Number(data.get('pnl')) * 100),
      discipline, reason: discipline === 'broken' ? String(data.get('reason')) : '',
      note: String(data.get('note')).trim(),
    })
  }
  return <form className="card trade-form" onSubmit={submit}>
    <h2>{trade ? '编辑交易' : '新增交易'}</h2>
    <div className="fields">
      <label>标的<input name="symbol" autoFocus required maxLength={16} pattern={String.raw`[A-Za-z0-9][A-Za-z0-9.\-]{0,15}`} placeholder="例如 AAPL" defaultValue={trade?.symbol} /></label>
      <label>交易日（美东）<input name="day" type="date" required max={today} defaultValue={trade?.day ?? today} /></label>
      <label>品种<select value={instrument} onChange={event => setInstrument(event.target.value as Instrument)}><option>股票</option><option>期权</option></select></label>
      <label>方向<select key={instrument} name="direction" defaultValue={trade?.instrument === instrument ? trade.direction : undefined}>{directions[instrument].map(item => <option key={item}>{item}</option>)}</select></label>
      <label>已实现盈亏（USD）<input name="pnl" type="number" step="0.01" required min="-999999999" max="999999999" placeholder="例如 -25.50" defaultValue={trade ? trade.pnl / 100 : undefined} /></label>
      <label>是否按计划<select value={discipline} onChange={event => setDiscipline(event.target.value as Discipline)}>{Object.entries(disciplineLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    {discipline === 'broken' && <label>违规原因<select name="reason" required defaultValue={trade?.reason || ''}><option value="" disabled>请选择</option>{reasons.map(reason => <option key={reason}>{reason}</option>)}</select></label>}
    <label>私密备注<textarea name="note" rows={3} maxLength={1500} defaultValue={trade?.note} placeholder="记录当时的想法，仅当前模拟身份在日志中可见" /></label>
    <div className="form-actions"><button className="primary">保存交易</button><button className="secondary" type="button" onClick={cancel}>取消</button></div>
  </form>
}

function SignedMoney({ cents }: { cents: number }) {
  return <span className={cents < 0 ? 'negative' : cents > 0 ? 'positive' : ''}>{cents > 0 ? '+' : ''}{money(cents)}</span>
}

function JournalPage({ today, owner, trades, journal, update }: {
  today: string; owner: Identity; trades: Trade[]; journal: Journal; update: Update
}) {
  const [editing, setEditing] = useState<Trade | 'new' | null>(null)
  const [sharing, setSharing] = useState<Trade | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const sorted = [...trades].sort((a, b) => b.day.localeCompare(a.day))

  function save(fields: Omit<Trade, 'id' | 'owner'>) {
    if (!editing) return
    const id = editing === 'new' ? crypto.randomUUID() : editing.id
    const record = { ...fields, owner, id }
    if (update(current => ({
      ...current, trades: editing === 'new' ? [record, ...current.trades] :
        current.trades.map(item => item.id === id && item.owner === owner ? record : item),
    }))) setEditing(null)
  }
  return <>
    <Heading title="交易日志" description="记下交易结果，以及当时是否遵守了规则。" action={
      <button className="primary" onClick={() => { setEditing('new'); setSharing(null); setDeleting(null) }}><Plus size={18} /> 新增交易</button>
    } />
    {editing && <TradeForm key={editing === 'new' ? 'new' : editing.id} today={today}
      trade={editing === 'new' ? undefined : editing} save={save} cancel={() => setEditing(null)} />}
    {sharing && trades.some(trade => trade.id === sharing.id) && <ShareForm key={sharing.id}
      trade={sharing} cancel={() => setSharing(null)} confirm={content => {
        if (update(current => publish(current, sharing.id, owner, content))) setSharing(null)
      }} />}
    <div className="list-heading"><h2>我的交易 <span>{trades.length} 笔</span></h2><span><LockKeyhole size={15} /> 默认私密</span></div>
    {!sorted.length && <div className="card empty">还没有交易记录。点击「新增交易」记第一笔。</div>}
    <div className="records">{sorted.map(trade => {
      const post = journal.publications.find(item => item.tradeId === trade.id)
      return <article className="card record" key={trade.id}>
        <div className="record-top">
          <div className="record-symbol"><div className="ticker-icon">{trade.symbol.slice(0, 2)}</div><div><h3>{trade.symbol}</h3><p>{trade.day} · {trade.instrument} · {trade.direction}</p></div></div>
          <strong className="record-pnl"><SignedMoney cents={trade.pnl} /></strong>
        </div>
        <div className="record-meta"><span className={'tag ' + trade.discipline}>{disciplineLabels[trade.discipline]}</span>{trade.reason && <span>{trade.reason}</span>}
          <span className="visibility">{post ? <Globe2 size={14} /> : <LockKeyhole size={14} />}{post ? '已公开心得' : '私密'}</span></div>
        {trade.note && <p className="private-note"><strong>私密备注</strong> {trade.note}</p>}
        <div className="record-actions">
          <button className="quiet" onClick={() => { setEditing(trade); setSharing(null); setDeleting(null); window.scrollTo(0, 0) }}>编辑</button>
          <button className="quiet" onClick={() => setDeleting(trade.id)}>删除</button>
          {post ? <>
            <a className="text-link" href={'#public/' + post.id}>查看公开内容</a>
            <button className="quiet negative" onClick={() => update(current => revoke(current, post.id, owner))}>撤回公开</button>
          </> : <button className="quiet share-action" onClick={() => { setSharing(trade); setEditing(null); setDeleting(null); window.scrollTo(0, 0) }}><Eye size={16} /> 准备公开</button>}
        </div>
        {deleting === trade.id && <div className="delete-box"><p>{post ? '删除交易也会移除公开复盘及其评论。' : '确定删除这笔交易？'}</p>
          <button className="danger" onClick={() => {
            if (update(current => ({
              ...current,
              trades: current.trades.filter(item => item.id !== trade.id || item.owner !== owner),
              publications: current.publications.filter(item => item.tradeId !== trade.id || item.owner !== owner),
            }))) setDeleting(null)
          }}>确认删除</button><button className="quiet" onClick={() => setDeleting(null)}>取消</button>
        </div>}
      </article>
    })}</div>
  </>
}

function ShareForm({ trade, confirm, cancel }: { trade: Trade; confirm: (content: PublicContent) => void; cancel: () => void }) {
  const [lesson, setLesson] = useState('')
  const [question, setQuestion] = useState('')
  const [preview, setPreview] = useState(false)
  const content = { symbol: trade.symbol, lesson: lesson.trim(), question: question.trim() }

  if (preview) return <section className="card trade-form" aria-label="公开预览">
    <h2>公开预览</h2>
    <PublicReadout content={content} />
    <div className="form-actions"><button className="primary" onClick={() => confirm(content)}>确认公开</button>
      <button className="secondary" onClick={() => setPreview(false)}>返回修改</button><button className="quiet" onClick={cancel}>取消</button></div>
  </section>

  return <form className="card trade-form" onSubmit={event => { event.preventDefault(); if (content.lesson) setPreview(true) }}>
    <h2>准备公开 · {trade.symbol}</h2>
    <p className="muted">公开前请检查心得和问题，避免手动填入盈亏、仓位或其他私密信息。</p>
    <label>公开心得<textarea autoFocus required rows={3} maxLength={1000} value={lesson} onChange={event => setLesson(event.target.value)} /></label>
    <label>想问的问题（选填）<textarea rows={2} maxLength={500} value={question} onChange={event => setQuestion(event.target.value)} /></label>
    <div className="form-actions"><button className="primary" disabled={!content.lesson}><Eye size={17} /> 预览公开内容</button><button type="button" className="secondary" onClick={cancel}>取消</button></div>
  </form>
}

function PublicReadout({ content }: { content: PublicContent }) {
  return <div className="public-readout">
    <h3>{content.symbol}</h3>
    <div><strong>公开心得</strong><p>{content.lesson}</p></div>
    {content.question && <div><strong>想问的问题</strong><p>{content.question}</p></div>}
  </div>
}

function PublicPage({ id, owner, journal, update }: {
  id?: string; owner: Identity; journal: Journal; update: Update
}) {
  const [comment, setComment] = useState('')
  const post = journal.publications.find(item => item.id === id)
  return <>
    <Heading title="公开复盘" description="分享一笔交易的心得，邀请另一个模拟身份给出反馈。" />
    <p className="demo-notice"><Globe2 size={18} /> 仅限同一浏览器内演示。A / B 不是真实账号隔离，数据不会跨设备同步。</p>
    {id ? <>
      <a className="text-link back-link" href="#public"><ArrowLeft size={17} /> 返回公开列表</a>
      {post ? <div className="public-detail">
        <article className="card trade-form"><PublicReadout content={post.content} />
          {post.owner === owner && <button className="secondary negative" onClick={() => update(current => revoke(current, post.id, owner))}>撤回公开</button>}
        </article>
        <section className="card trade-form"><h2>评论 <span className="muted">· {post.comments.length}</span></h2>
          {post.comments.map(item => <div className="comment" key={item.id}><span className="ticker-icon">{item.author}</span><p>{item.body}</p></div>)}
          <form onSubmit={event => {
            event.preventDefault()
            if (update(current => addComment(current, post.id, owner, comment))) setComment('')
          }}>
            <label>写评论<textarea required rows={2} maxLength={500} value={comment} onChange={event => setComment(event.target.value)} /></label>
            <button className="primary" disabled={!comment.trim()}>发表评论</button>
          </form>
        </section>
      </div> : <div className="card empty" role="status">这条公开复盘已撤回或不存在。</div>}
    </> : journal.publications.length ? <div className="records">
      {[...journal.publications].reverse().map(item => <article className="card public-card" key={item.id}>
        <PublicReadout content={item.content} />
        <a className="text-link" href={'#public/' + item.id}>查看 {item.content.symbol} 详情 <ArrowRight size={16} /></a>
      </article>)}
    </div> : <div className="card empty"><Globe2 size={28} /><h2>还没有公开复盘</h2><p>可以在交易日志中为单笔交易撰写公开心得。</p><a className="text-link" href="#journal">打开交易日志 <ArrowRight size={16} /></a></div>}
  </>
}

function Weekly({ today, owner, trades, journal, update }: {
  today: string; owner: Identity; trades: Trade[]; journal: Journal; update: Update
}) {
  const [offset, setOffset] = useState(0)
  const monday = shiftDay(weekStart(today), offset * 7)
  const stats = summarize(trades, monday)
  const key = privateKey(owner, monday)
  return <>
    <Heading title="周复盘" description="看看这周守了哪些规则，再为下周选一件要改的事。" />
    <div className="week-picker">
      <button className="secondary icon-button" aria-label="上一周" onClick={() => setOffset(offset - 1)}><ChevronLeft size={19} /></button>
      <strong>{monday} – {shiftDay(monday, 6)}</strong>
      <button className="secondary icon-button" aria-label="下一周" onClick={() => setOffset(offset + 1)} disabled={offset >= 0}><ChevronRight size={19} /></button>
    </div>
    <div className="stats">
      <section className="card stat"><span>交易笔数</span><strong>{stats.total} <small>笔</small></strong></section>
      <section className="card stat"><span>守纪率</span><strong>{stats.rate === null ? '—' : new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 }).format(stats.rate)}</strong><p>{stats.followed} 笔按计划 / {stats.eligible} 笔纳入统计</p></section>
      <section className="card stat"><span>无盘前计划</span><strong>{stats.unplanned} <small>笔</small></strong><p>不计入守纪率</p></section>
    </div>
    <div className="review-layout">
      <section className="card review-card"><h2>已实现盈亏（USD）</h2>
        <div className="metric"><span><ArrowUpRight size={18} /> 计划内</span><strong><SignedMoney cents={stats.plannedPnl} /></strong></div>
        <div className="metric"><span><ArrowDownRight size={18} /> 计划外</span><strong><SignedMoney cents={stats.brokenPnl} /></strong></div>
        <div className="metric"><span>无盘前计划</span><strong><SignedMoney cents={stats.unplannedPnl} /></strong></div>
      </section>
      <section className="card review-card"><h2>常见违规原因</h2>
        {stats.frequency.length ? stats.frequency.map(({ reason, count }) => (
          <div className="reason" key={reason}><span>{reason}</span><strong>{count} 笔</strong><meter min={0} max={stats.eligible - stats.followed} value={count} aria-label={reason}>{count} 笔</meter></div>
        )) : <p className="muted">本周没有违规记录。</p>}
      </section>
    </div>
    <Habit key={key} initial={journal.habits[key] ?? ''} save={habit => update(current => ({
      ...current, habits: { ...current.habits, [key]: habit },
    }))} />
  </>
}

function Habit({ initial, save }: { initial: string; save: (value: string) => boolean }) {
  const [saved, setSaved] = useState(false)
  return <form className="card trade-form" onSubmit={event => {
    event.preventDefault()
    setSaved(save(String(new FormData(event.currentTarget).get('habit')).trim()))
  }} onChange={() => setSaved(false)}>
    <label className="habit-label">下周只改一件事<textarea name="habit" rows={3} maxLength={400} defaultValue={initial} placeholder="例如：没有等到入场信号，就继续观望" /></label>
    <div className="form-actions"><button className="primary">保存改进目标</button>{saved && <span className="feedback" role="status">已保存</span>}</div>
  </form>
}
