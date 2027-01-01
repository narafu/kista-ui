import { describe, expect, it } from 'vitest'
import { KNOWN_DIFFERENCES, diffSpecs } from './diff.mjs'

// 알고 있는 차이(아래 KNOWN)를 품은 최소 스펙 — ui는 뺐고 api는 아직 싣는다
const spec = ({ paths = {}, schemas = {}, withMarketSessions = false } = {}) => ({
  paths,
  components: {
    schemas: {
      MetaBundle: withMarketSessions
        ? { type: 'object', required: ['marketSessions', 'meta'], properties: { meta: { type: 'string' }, marketSessions: { type: 'array' } } }
        : { type: 'object', required: ['meta'], properties: { meta: { type: 'string' } } },
      ...schemas,
    },
  },
})
const get = (extra = {}) => ({ get: { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], ...extra } })

// 목록과 날짜를 고정한다 — 실제 KNOWN_DIFFERENCES·오늘 날짜로 돌리면 항목을 지우거나 예정일이 지난 뒤 이 파일의 기대가 모두 바뀐다
const MARKET_SESSIONS = { until: 'api가 스펙에서 빼면 같아진다', due: '2027-01-16' }
const KNOWN = [
  { at: 'components.schemas.MetaBundle.properties.marketSessions', ...MARKET_SESSIONS },
  { at: 'components.schemas.MetaBundle.required', ...MARKET_SESSIONS },
]
const BEFORE_DUE = { today: '2027-01-01', known: KNOWN }

describe('KNOWN_DIFFERENCES', () => {
  // it.each로 돌리면 목록이 비었을 때 테스트가 없는 묶음이 되어 실패한다 — 차이를 모두 정리한 []도 정상이다
  it('항목마다 끝나는 조건과 실제로 있는 예정일이 있다', () => {
    for (const { at, until, due } of KNOWN_DIFFERENCES) {
      expect(until?.trim(), `${at}의 until`).toBeTruthy()
      expect(due, `${at}의 due`).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(new Date(`${due}T00:00:00Z`).toISOString().slice(0, 10), `${at}의 due`).toBe(due)
    }
  })
})

describe('diffSpecs', () => {
  it('키 순서·설명·예시가 달라도 같다고 본다', () => {
    const ui = spec({ paths: { '/api/a': get({ description: 'ui 설명' }) } })
    const api = spec({ withMarketSessions: true, paths: { '/api/a': { get: { parameters: [{ schema: { type: 'string' }, required: true, in: 'path', name: 'id', example: 1 }] } } } })
    expect(diffSpecs(ui, api, BEFORE_DUE)).toEqual([])
  })

  it('ui에만 있는 개발용 경로와 토큰 응답은 세지 않는다', () => {
    const ui = spec({ paths: { '/api/auth/dev-token': { post: {} }, '/api/admin/scheduler/open': { post: {} } }, schemas: { TokenResponse: { type: 'object' } } })
    expect(diffSpecs(ui, spec({ withMarketSessions: true }), BEFORE_DUE)).toEqual([])
  })

  it('api에 새로 생긴 경로와 바뀐 스키마를 알린다', () => {
    const api = spec({ withMarketSessions: true, paths: { '/api/b': get() }, schemas: { Order: { type: 'object', properties: { qty: { type: 'integer' } } } } })
    const ui = spec({ schemas: { Order: { type: 'object', properties: { qty: { type: 'number' } } } } })
    expect(diffSpecs(ui, api, BEFORE_DUE)).toEqual(['ui에 없는 경로: GET /api/b', '스키마가 다름: components.schemas.Order.properties.qty.type'])
  })

  it('이름이 summary·description인 응답 필드가 바뀌어도 알린다', () => {
    const fields = (type) => ({ Backtest: { type: 'object', properties: { summary: { type }, description: { type, description: '설명' } } } })
    const problems = diffSpecs(spec({ schemas: fields('string') }), spec({ withMarketSessions: true, schemas: fields('boolean') }), BEFORE_DUE)
    expect(problems).toEqual([
      '스키마가 다름: components.schemas.Backtest.properties.description.type',
      '스키마가 다름: components.schemas.Backtest.properties.summary.type',
    ])
  })

  it('알고 있는 차이가 없어지면 목록에서 지우라고 알린다', () => {
    expect(diffSpecs(spec(), spec(), BEFORE_DUE)).toEqual([
      '알고 있는 차이가 없어졌다 — KNOWN_DIFFERENCES에서 지운다: components.schemas.MetaBundle.properties.marketSessions',
      '알고 있는 차이가 없어졌다 — KNOWN_DIFFERENCES에서 지운다: components.schemas.MetaBundle.required',
    ])
  })

  it('예정일이 지났는데 차이가 남아 있으면 조건을 다시 보라고 알린다', () => {
    const problems = diffSpecs(spec(), spec({ withMarketSessions: true }), { today: '2027-01-17', known: KNOWN })
    expect(problems).toHaveLength(2)
    expect(problems[0]).toMatch(/^알고 있는 차이의 예정일\(2027-01-16\)이 지났다 — .*: components\.schemas\.MetaBundle\.properties\.marketSessions$/)
  })

  it('예정일 당일까지는 알리지 않는다', () => {
    expect(diffSpecs(spec(), spec({ withMarketSessions: true }), { today: '2027-01-16', known: KNOWN })).toEqual([])
  })
})
