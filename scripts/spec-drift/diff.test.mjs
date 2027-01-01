import { describe, expect, it } from 'vitest'
import { KNOWN_DIFFERENCES, diffSpecs } from './diff.mjs'

// 알고 있는 차이(MetaBundle.marketSessions)를 품은 최소 스펙 — ui는 뺐고 api는 아직 싣는다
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

// 예정일 전으로 고정한다 — 실제 날짜로 돌리면 예정일이 지난 뒤 이 파일의 기대가 모두 바뀐다
const BEFORE_DUE = { today: '2027-01-01' }

describe('KNOWN_DIFFERENCES', () => {
  it.each(KNOWN_DIFFERENCES)('$at 에 끝나는 조건과 실제로 있는 예정일이 있다', ({ until, due }) => {
    expect(until.trim()).not.toBe('')
    expect(due).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(new Date(`${due}T00:00:00Z`).toISOString().slice(0, 10)).toBe(due)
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
    const problems = diffSpecs(spec(), spec({ withMarketSessions: true }), { today: '2027-01-17' })
    expect(problems).toHaveLength(2)
    expect(problems[0]).toMatch(/^알고 있는 차이의 예정일\(2027-01-16\)이 지났다 — .*: components\.schemas\.MetaBundle\.properties\.marketSessions$/)
  })

  it('예정일 당일까지는 알리지 않는다', () => {
    expect(diffSpecs(spec(), spec({ withMarketSessions: true }), { today: '2027-01-16' })).toEqual([])
  })
})
