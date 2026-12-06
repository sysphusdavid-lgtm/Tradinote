export type Identity = 'A' | 'B'
export type Discipline = 'followed' | 'broken' | 'unplanned'
export type Instrument = '股票' | '期权'

export const directions = {
  股票: ['做多', '做空'],
  期权: ['买入看涨', '买入看跌', '卖出看涨', '卖出看跌'],
} as const

export const disciplineLabels = {
  followed: '按计划',
  broken: '没按计划',
  unplanned: '无盘前计划',
}

export const reasons = ['追涨杀跌', '提前入场', '移动止损', '超出交易上限', '其他']

export interface Trade {
  id: string
  owner: Identity
  symbol: string
  day: string
  instrument: Instrument
  direction: string
  pnl: number // Integer USD cents
  discipline: Discipline
  reason: string
  note: string
}

export interface Plan {
  max: number
  entry: string
  stop: string
  skipped: boolean
}

export interface PublicContent {
  symbol: string
  lesson: string
  question: string
}

export interface Publication {
  id: string
  tradeId: string
  owner: Identity
  content: PublicContent
  comments: { id: string; author: Identity; body: string }[]
}

export interface Journal {
  trades: Trade[]
  plans: Record<string, Plan>
  habits: Record<string, string>
  publications: Publication[]
}

const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function weekday(day: string) {
  return new Date(day + 'T00:00:00Z').getUTCDay()
}

export function tradingDay(now = new Date()) {
  const day = eastern.format(now)
  const weekdayNumber = weekday(day)
  return shiftDay(day, weekdayNumber === 0 ? -2 : weekdayNumber === 6 ? -1 : 0)
}

export function weekStart(day: string) {
  return shiftDay(day, -((weekday(day) + 6) % 7))
}

export function privateKey(owner: Identity, day: string) {
  return owner + ':' + day
}

export function seedJournal(today: string): Journal {
  const monday = weekStart(today)
  const samples = [
    { symbol: 'AAPL', instrument: '股票', direction: '做多', pnl: 14500, discipline: 'followed', reason: '' },
    { symbol: 'NVDA', instrument: '期权', direction: '买入看涨', pnl: -8500, discipline: 'broken', reason: '追涨杀跌' },
    { symbol: 'SPY', instrument: '期权', direction: '买入看跌', pnl: 9200, discipline: 'followed', reason: '' },
    { symbol: 'MSFT', instrument: '股票', direction: '做多', pnl: -4300, discipline: 'broken', reason: '追涨杀跌' },
    { symbol: 'AMD', instrument: '股票', direction: '做空', pnl: 3600, discipline: 'unplanned', reason: '' },
  ] satisfies Pick<Trade, 'symbol' | 'instrument' | 'direction' | 'pnl' | 'discipline' | 'reason'>[]

  return {
    trades: samples.map((sample, index) => ({
      ...sample, id: 'sample-' + index, owner: 'A',
      day: [shiftDay(monday, index), today].sort()[0],
      note: '模拟交易记录',
    })),
    plans: {}, habits: {}, publications: [],
  }
}

export function summarize(trades: Trade[], monday: string) {
  const sunday = shiftDay(monday, 6)
  const week = trades.filter(trade => trade.day >= monday && trade.day <= sunday)
  const followed = week.filter(trade => trade.discipline === 'followed')
  const broken = week.filter(trade => trade.discipline === 'broken')
  const unplanned = week.filter(trade => trade.discipline === 'unplanned')
  const eligible = followed.length + broken.length
  const pnl = (items: Trade[]) => items.reduce((sum, trade) => sum + trade.pnl, 0)
  const frequency = reasons.map(reason => ({
    reason, count: broken.filter(trade => trade.reason === reason).length,
  })).filter(item => item.count > 0).sort((a, b) => b.count - a.count)

  return {
    total: week.length, followed: followed.length, eligible, unplanned: unplanned.length,
    rate: eligible ? followed.length / eligible : null,
    plannedPnl: pnl(followed), brokenPnl: pnl(broken), unplannedPnl: pnl(unplanned), frequency,
  }
}

export function addComment(journal: Journal, id: string, author: Identity, body: string): Journal {
  const publication = journal.publications.find(item => item.id === id)
  if (!publication || !body.trim()) return journal
  const comment = { id: crypto.randomUUID(), author, body: body.trim() }
  return {
    ...journal,
    publications: journal.publications.map(item => item === publication
      ? { ...item, comments: [...item.comments, comment] } : item),
  }
}

export function revoke(journal: Journal, id: string, owner: Identity): Journal {
  return {
    ...journal,
    publications: journal.publications.filter(item => item.id !== id || item.owner !== owner),
  }
}

export function publish(journal: Journal, tradeId: string, owner: Identity, content: PublicContent): Journal {
  const trade = journal.trades.find(item => item.id === tradeId && item.owner === owner)
  if (!trade || journal.publications.some(item => item.tradeId === tradeId)) return journal
  return {
    ...journal,
    publications: [...journal.publications, {
      id: crypto.randomUUID(), tradeId, owner, comments: [],
      content: { symbol: content.symbol, lesson: content.lesson, question: content.question },
    }],
  }
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = (cents: number) => usd.format(cents / 100)
