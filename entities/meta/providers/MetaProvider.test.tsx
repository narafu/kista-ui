import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MetaProvider, useMeta } from './MetaProvider'
import { strategyTypeMeta, testMeta } from '../__fixtures__/testMeta'

describe('MetaProvider labelOf', () => {
  it('메타 label을 표시하고, 메타에 없는 코드는 코드 그대로 표시한다', () => {
    const meta = {
      ...testMeta,
      strategyTypes: [strategyTypeMeta({ code: 'INFINITE', label: '무한매수법' })],
      strategyStatuses: [{ code: 'ACTIVE', label: '운영중' }],
    }
    const { result } = renderHook(() => useMeta(), {
      wrapper: ({ children }) => <MetaProvider meta={meta}>{children}</MetaProvider>,
    })

    expect(result.current.labelOf('strategyTypes', 'INFINITE')).toBe('무한매수법')
    expect(result.current.labelOf('strategyTypes', 'VR')).toBe('VR')
    expect(result.current.labelOf('strategyStatuses', 'ACTIVE')).toBe('운영중')
    // 주문 유형은 괄호 설명을 뗀 짧은 이름
    expect(result.current.labelOf('orderTypes', 'LOC')).toBe('LOC')
    expect(result.current.labelOf('orderTypes', 'LIMIT')).toBe('LIMIT')
    // @ts-expect-error tickers 항목에는 label이 없어 labelOf로 받지 않는다(종목 이름은 findTicker)
    result.current.labelOf('tickers', 'TQQQ')
  })
})
