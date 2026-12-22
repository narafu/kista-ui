// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BULK_REGISTER_MAX_ITEMS, FINANCE_AMOUNT_MAX, FINANCE_DATE_MAX, FINANCE_DATE_MIN, FINANCE_MEMO_MAX_LENGTH, FINANCE_NAME_MAX_LENGTH,
  STRATEGY_SUGGESTION_MAX_COUNT, STRATEGY_SUGGESTION_MAX_LENGTH,
} from './inputLimits'

// 상한은 kista-api 요청 검증이 원본이다 — 생성 타입에는 maxLength·maximum이 남지 않아 openapi.json에서 직접 읽어 맞춰 본다
interface PropertySpec { maxLength?: number; maximum?: number; maxItems?: number; description?: string; items?: PropertySpec }
const schemas = (JSON.parse(readFileSync(new URL('../../../openapi.json', import.meta.url), 'utf8')) as {
  components: { schemas: Record<string, { properties: Record<string, PropertySpec> }> }
}).components.schemas
const prop = (schema: string, name: string): PropertySpec => schemas[schema].properties[name]

describe('가계부 입력 상한', () => {
  it.each([
    ['FinanceCategoryRequest', 'name'],
    ['FinanceAccountRequest', 'name'],
    ['FinanceAccountRequest', 'institution'],
    ['FinanceAccountRequest', 'owner'],
    ['FinanceAccountRequest', 'accountNo'],
    ['AssetSnapshotRequest', 'strategy'],
  ])('%s.%s 글자 수는 FINANCE_NAME_MAX_LENGTH', (schema, name) => {
    expect(prop(schema, name).maxLength).toBe(FINANCE_NAME_MAX_LENGTH)
  })

  it.each([
    ['FinanceTransactionRequest', 'memo'],
    ['AssetSnapshotRequest', 'memo'],
    ['FinanceAccountRequest', 'memo'],
  ])('%s.%s 글자 수는 FINANCE_MEMO_MAX_LENGTH', (schema, name) => {
    expect(prop(schema, name).maxLength).toBe(FINANCE_MEMO_MAX_LENGTH)
  })

  it.each([
    ['FinanceTransactionRequest', 'amount'],
    ['AssetSnapshotRequest', 'amount'],
    ['FinanceBudgetRequest', 'amount'],
  ])('%s.%s 최댓값은 FINANCE_AMOUNT_MAX', (schema, name) => {
    expect(prop(schema, name).maximum).toBe(FINANCE_AMOUNT_MAX)
  })

  // 날짜 범위는 스펙에 제약 키가 없어 설명 문구로만 실린다
  it.each([
    ['FinanceTransactionRequest', 'transactionDate'],
    ['AssetSnapshotRequest', 'entryDate'],
    ['FinanceBudgetRequest', 'applyStartDate'],
  ])('%s.%s 설명의 날짜 범위가 FINANCE_DATE_MIN~MAX', (schema, name) => {
    expect(prop(schema, name).description).toContain(`${FINANCE_DATE_MIN} ~ ${FINANCE_DATE_MAX}`)
  })

  it.each(['assets', 'transactions'])('일괄 등록 %s 항목 수는 BULK_REGISTER_MAX_ITEMS', (name) => {
    expect(prop('BulkFinanceRegisterRequest', name).maxItems).toBe(BULK_REGISTER_MAX_ITEMS)
  })

  it('운용전략 추천 목록의 항목 글자 수·항목 수', () => {
    expect(prop('StrategySuggestionsRequest', 'suggestions').items?.maxLength).toBe(STRATEGY_SUGGESTION_MAX_LENGTH)
    expect(prop('StrategySuggestionsRequest', 'suggestions').maxItems).toBe(STRATEGY_SUGGESTION_MAX_COUNT)
  })
})
