import { describe, expect, it } from 'vitest'
import { addComment, publish, revoke, seedJournal, summarize, tradingDay, weekStart } from '../src/model'

describe('美东交易日', () => {
  it.each([
    ['2026-07-14T15:59:00Z', '2026-07-14'],
    ['2026-07-14T16:01:00Z', '2026-07-14'],
    ['2026-12-02T15:59:00Z', '2026-12-02'],
    ['2026-12-02T16:01:00Z', '2026-12-02'],
  ])('北京时间午夜前后 %s 都归同一个交易日', (time, day) => {
    expect(tradingDay(new Date(time))).toBe(day)
  })

  it('周末默认回到上周五，周复盘从周一开始', () => {
    expect(tradingDay(new Date('2026-12-06T14:00:00Z'))).toBe('2026-12-04')
    expect(weekStart('2026-12-04')).toBe('2026-11-30')
  })
})

describe('周复盘口径', () => {
  const journal = seedJournal('2026-12-04')
  it('五笔样例中，两笔按计划、两笔没按计划、一笔无计划', () => {
    expect(summarize(journal.trades, '2026-11-30')).toEqual({
      total: 5, followed: 2, eligible: 4, unplanned: 1, rate: .5,
      plannedPnl: 23700, brokenPnl: -12800, unplannedPnl: 3600,
      frequency: [{ reason: '追涨杀跌', count: 2 }],
    })
  })
  it('无计划时比例为空，其他周的数据不纳入统计', () => {
    expect(summarize(journal.trades.filter(trade => trade.discipline === 'unplanned'), '2026-11-30').rate).toBeNull()
    expect(summarize(journal.trades, '2026-11-23').total).toBe(0)
  })
})

it('公开内容按字段选取，非所有者不能撤回，撤回后不能再评论', () => {
  const journal = seedJournal('2026-12-04')
  const trade = journal.trades[0]
  const content = { ...trade, lesson: '等确认', question: '什么时候确认？' }
  expect(publish(journal, trade.id, 'B', content)).toBe(journal)
  const published = publish(journal, trade.id, 'A', content)
  const [post] = published.publications
  expect(post.content).toEqual({ symbol: trade.symbol, lesson: content.lesson, question: content.question })
  expect(revoke(published, post.id, 'B').publications).toHaveLength(1)
  const commented = addComment(published, post.id, 'B', ' 保留观察时间 ')
  expect(commented.publications[0].comments[0]).toMatchObject({ author: 'B', body: '保留观察时间' })
  const revoked = revoke(commented, post.id, 'A')
  expect(addComment(revoked, post.id, 'B', '再评论')).toBe(revoked)
  expect(publish(revoked, trade.id, 'A', content).publications[0].id).not.toBe(post.id)
})
