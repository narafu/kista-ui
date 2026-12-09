import { describe, expect, it } from 'vitest'
import type { RuntimeConfig } from './runtimeSettings'
import { validateAdminSettings as validate } from './validateAdminSettings'

const valid: RuntimeConfig = {
  auth: { approvalRequired: true },
  brokers: { TOSS: { enabled: true }, MOCK: { enabled: true }, MERITZ: { enabled: true } },
  benchmarks: {
    etf: { allowedValues: ['SPY', 'QQQ'], defaultValue: 'SPY' },
  },
  strategies: {
    INFINITE: { enabled: true, fields: {
      ticker: { customizable: true, allowedValues: ['SOXL'], defaultValue: 'SOXL' },
      divisionCount: { customizable: true, allowedValues: [20], defaultValue: 20 },
    } },
    PRIVACY: { enabled: true, fields: {
      ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' },
    } },
    VR: { enabled: true, fields: {
      ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
      bandWidth: { customizable: true, allowedValues: [10], defaultValue: 10 },
      intervalWeeks: { customizable: true, allowedValues: [2], defaultValue: 2 },
    } },
    DCA: { enabled: false, fields: { ticker: { customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } } },
  },
}

const supported = { etf: ['SPY', 'QQQ', 'QLD'], tickers: { INFINITE: ['SOXL', 'TQQQ'], DCA: ['UPRO', 'QLD'] } }
const validateAdminSettings = (value: RuntimeConfig) => validate(value, supported, '거치')

describe('validateAdminSettings', () => {
  it('accepts a complete valid document', () => expect(validateAdminSettings(valid)).toEqual({}))
  it('rejects empty allowed values', () => {
    const value = structuredClone(valid)
    value.strategies.INFINITE.fields.ticker.allowedValues = []
    expect(validateAdminSettings(value)).toMatchObject({ 'INFINITE.ticker': expect.any(String) })
  })
  it('requires the default in allowed values', () => {
    const value = structuredClone(valid)
    value.strategies.VR.fields.bandWidth!.defaultValue = 15
    expect(validateAdminSettings(value)).toMatchObject({ 'VR.bandWidth': expect.any(String) })
  })
  it('requires a fixed field to contain only its default', () => {
    const value = structuredClone(valid)
    value.strategies.PRIVACY.fields.ticker.allowedValues.push('TQQQ')
    expect(validateAdminSettings(value)).toMatchObject({ 'PRIVACY.ticker': expect.any(String) })
  })
  it('requires a fixed recurring mode to be HOLD only', () => {
    const value = structuredClone(valid)
    value.strategies.VR.fields.recurringMode = { customizable: false, allowedValues: ['DEPOSIT'], defaultValue: 'DEPOSIT' }
    expect(validateAdminSettings(value)).toMatchObject({ 'VR.recurringMode': expect.any(String) })
  })
  it('requires the ETF benchmark default in allowed values', () => {
    const value = structuredClone(valid)
    value.benchmarks!.etf.defaultValue = 'QLD'
    expect(validateAdminSettings(value)).toMatchObject({ 'benchmarks.etf': expect.any(String) })
  })
  it('rejects ETF benchmark symbols the server does not support', () => {
    const value = structuredClone(valid)
    value.benchmarks!.etf.allowedValues.push('VOO')
    expect(validateAdminSettings(value)).toMatchObject({ 'benchmarks.etf': expect.stringContaining('VOO') })
  })
  it('accepts an ETF benchmark symbol the server newly supports', () => {
    const value = structuredClone(valid)
    value.benchmarks!.etf.allowedValues.push('VOO')
    expect(validate(value, { ...supported, etf: ['SPY', 'QQQ', 'VOO'] }, '거치')).toEqual({})
  })
  it('rejects strategy tickers the server no longer supports', () => {
    const value = structuredClone(valid)
    value.strategies.DCA.fields.ticker.allowedValues.push('BITO')
    expect(validateAdminSettings(value)).toEqual({ 'DCA.ticker': expect.stringContaining('BITO') })
  })
  // 낡은 meta라 지원 목록이 비면 직접 입력으로 편집한다 — 그 값을 모두 미지원으로 막지 않는다
  it('skips the support check when the supported list is empty', () => {
    const value = structuredClone(valid)
    value.benchmarks!.etf.allowedValues.push('VOO')
    expect(validate(value, { etf: [], tickers: {} }, '거치')).toEqual({})
  })
  it.each([
    [true, '기본값을 지원 종목으로 바꾼 뒤 허용을 해제하세요.'],
    [false, '사용자 변경을 켜고 기본값을 지원 종목으로 바꾸세요.'],
  ])('tells how to clear an unsupported default (customizable=%s)', (customizable, hint) => {
    const value = structuredClone(valid)
    value.strategies.INFINITE.fields.ticker = { customizable, allowedValues: ['OLD'], defaultValue: 'OLD' }
    expect(validateAdminSettings(value)['INFINITE.ticker']).toBe(`지원하지 않는 종목입니다: OLD. ${hint}`)
  })
})
