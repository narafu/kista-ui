import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import type { RuntimeConfig } from '../model/runtimeSettings'
import type { MetaBundle } from '@domains/meta/model/types'
import { AdminSettingsForm } from './AdminSettingsForm'

// 메타(전략별 availableTickers·ETF 벤치마크)를 테스트마다 바꾼다 — renderForm이 renderApp meta로 넘긴다
const tickerState = { INFINITE: [] as string[], DCA: [] as string[], ETF: [] as string[], infiniteFixed: false }
// testMeta.strategyTypes는 비어 있어 이름이 필요한 전략 유형만 라벨을 준다
const metaOverride = (): Partial<MetaBundle> => ({
  strategyTypes: [
    strategyTypeMeta({ code: 'PRIVACY', label: 'Fanding P전략', availableTickers: ['SOXL'], tickerFixed: true }),
    strategyTypeMeta({ code: 'INFINITE', label: '무한매수법', availableTickers: tickerState.INFINITE, tickerFixed: tickerState.infiniteFixed }),
    strategyTypeMeta({ code: 'DCA', label: '적립식 분할매매', availableTickers: tickerState.DCA }),
    strategyTypeMeta({ code: 'VR', label: '밸류리밸런싱', availableTickers: ['TQQQ'], tickerFixed: true }),
  ],
  etfBenchmarkSymbols: tickerState.ETF.map((code) => ({ code, label: code })),
})

const settings: RuntimeConfig = {
  auth: { approvalRequired: true },
  brokers: { TOSS: { enabled: true }, MOCK: { enabled: true }, MERITZ: { enabled: true } },
  benchmarks: {
    etf: { allowedValues: ['SPY', 'QQQ'], defaultValue: 'SPY' },
  },
  strategies: {
    INFINITE: { enabled: true, fields: {
      ticker: { customizable: true, allowedValues: ['SOXL', 'TQQQ'], defaultValue: 'SOXL' },
      divisionCount: { customizable: true, allowedValues: [20, 30], defaultValue: 20 },
    } },
    PRIVACY: { enabled: true, fields: { ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' } } },
    VR: { enabled: true, fields: {
      ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
      bandWidth: { customizable: true, allowedValues: [10, 15], defaultValue: 15 },
      intervalWeeks: { customizable: true, allowedValues: [1, 2], defaultValue: 2 },
    } },
    DCA: { enabled: false, fields: { ticker: { customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } } },
  },
}

const SETTINGS_KEY = ['get', '/api/admin/settings']

// 서버 대역 — GET은 현재 서버값, PUT은 받은 바디를 새 서버값으로 저장하고 돌려준다. 캐시 시드와 같은 값이라 마운트 재조회는 화면을 바꾸지 않는다
let server: { current: RuntimeConfig }
let lastRender: ReturnType<typeof renderApp> & { requests: ApiRequest[] }

function renderForm(data: RuntimeConfig = settings, handlers: Parameters<typeof mockApi>[0] = {}) {
  server = { current: data }
  const api = mockApi({
    'GET /api/admin/settings': () => server.current as never,
    'PUT /api/admin/settings': (req) => {
      server.current = req.body as RuntimeConfig
      return server.current as never
    },
    ...handlers,
  })
  const queryClient = createQueryClient()
  queryClient.setQueryData(SETTINGS_KEY, data)
  lastRender = { ...renderApp(<AdminSettingsForm />, { queryClient, meta: metaOverride() }), requests: api.requests }
  return lastRender
}

const puts = () => lastRender.requests.filter((r) => r.method === 'PUT')
const lastPut = () => puts().at(-1)?.body

describe('AdminSettingsForm', () => {
  beforeEach(() => {
    tickerState.INFINITE = ['SOXL', 'TQQQ', 'USD']
    tickerState.DCA = ['UPRO', 'QLD', 'BITO', 'EETH']
    tickerState.ETF = ['SPY', 'QQQ', 'QLD', 'IBIT', 'ETHA']
    tickerState.infiniteFixed = false
  })

  // 체크 목록의 행 = 그 칸이 고를 수 있는 종목
  const rowsOf = (label: string, index = 0) =>
    within(screen.getAllByRole('radiogroup', { name: `${label} 기본값` })[index]).getAllByRole('radio')
      .map((radio) => radio.getAttribute('aria-label')!.replace(' 기본값', ''))

  it('종목 후보는 그 전략이 지원하는 종목이다 — INFINITE에 DCA 전용 종목이 없다', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: /설정 펼치기/ }))

    expect(rowsOf('종목', 0)).toEqual(['SOXL', 'TQQQ', 'USD'])
    expect(rowsOf('종목', 1)).toEqual(['UPRO', 'QLD', 'BITO', 'EETH'])
    expect(rowsOf('ETF 벤치마크 자산')).toEqual(['SPY', 'QQQ', 'QLD', 'IBIT', 'ETHA'])
    expect(screen.queryByRole('combobox', { name: /추가/ })).not.toBeInTheDocument()
  })

  it('메타에 새 ETF 종목이 생기면 코드 변경 없이 목록에 뜨고 허용해 저장할 수 있다', async () => {
    const user = userEvent.setup()
    tickerState.ETF = [...tickerState.ETF, 'NEWT']
    renderForm()

    await user.click(screen.getByRole('checkbox', { name: 'NEWT 허용' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      benchmarks: { etf: { allowedValues: ['SPY', 'QQQ', 'NEWT'], defaultValue: 'SPY' } },
    })))
  })

  it('허용하지 않은 종목은 기본값으로 고를 수 없다', () => {
    renderForm()
    expect(screen.getByRole('radio', { name: 'USD 기본값' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('radio', { name: 'TQQQ 기본값' })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('지원 목록이 비면(낡은 메타) 직접 입력으로 허용값을 추가한다', async () => {
    const user = userEvent.setup()
    tickerState.INFINITE = []
    renderForm()

    await user.type(screen.getByRole('textbox', { name: '종목 추가' }), 'usd{Enter}')
    expect(screen.getByRole('radio', { name: 'USD 기본값' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('warns about and submits the approval side effect without optimistic changes', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('switch', { name: '관리자 승인 필요' }))
    expect(screen.getByText(/가입 승인 대기 상태가 해제/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({ auth: { approvalRequired: false } })))
  })

  it('DCA 전략 토글을 켜서 저장하면 strategies.DCA.enabled=true로 전송한다', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('switch', { name: '적립식 분할매매' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ DCA: expect.objectContaining({ enabled: true }) }),
    })))
  })

  it('꺼진 전략은 요약만 보이고 펼치면 설정을 편집할 수 있다', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(screen.getByText('종목 UPRO')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).toBeNull()

    const expand = screen.getByRole('button', { name: /설정 펼치기/ })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    await user.click(expand)
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).not.toBeNull()
    expect(screen.getByRole('button', { name: /설정 접기/ })).toHaveAttribute('aria-controls', 'strategy-DCA-fields')

    // 켰다가 다시 끄면 수동 펼침이 풀려 접힌다
    await user.click(screen.getByRole('switch', { name: '적립식 분할매매' }))
    await user.click(screen.getByRole('switch', { name: '적립식 분할매매' }))
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).toBeNull()
  })

  it('전략을 끄면 그 전략 설정을 접는다', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(document.getElementById('vr-band-add')).not.toBeNull()

    await user.click(screen.getByRole('switch', { name: '밸류리밸런싱' }))
    expect(document.getElementById('vr-band-add')).toBeNull()
    expect(screen.getByText('종목 TQQQ · 밴드 15% · 2주')).toBeInTheDocument()
  })

  it('저장 시 접힌 전략에 오류가 있으면 펼쳐서 보여준다', async () => {
    const user = userEvent.setup()
    renderForm({ ...settings, strategies: { ...settings.strategies, DCA: { enabled: false, fields: { ticker: { customizable: true, allowedValues: ['UPRO'], defaultValue: 'BITO' } } } } })
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).toBeNull()

    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).not.toBeNull()
    expect(screen.getByText('기본값은 허용값에 포함되어야 합니다.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /설정 (펼치기|접기)/ })).not.toBeInTheDocument()
    expect(puts()).toHaveLength(0)
  })

  it('저장 시 첫 오류 필드의 입력으로 포커스를 옮긴다', async () => {
    const user = userEvent.setup()
    const invalid = structuredClone(settings)
    invalid.strategies.INFINITE.fields.divisionCount!.defaultValue = 99
    renderForm(invalid)
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    expect(screen.getByRole('textbox', { name: '분할 수 추가' })).toHaveFocus()
    expect(puts()).toHaveLength(0)
  })

  it('전략 생성 토글은 P전략 → 무한매수법 → VR → DCA 순이다', () => {
    renderForm()
    // 켜진 전략은 필드 토글이 사이에 끼므로 전략 토글끼리의 문서 순서만 본다
    const strategySwitches = ['Fanding P전략', '무한매수법', '밸류리밸런싱', '적립식 분할매매']
      .map((name) => screen.getByRole('switch', { name }))
    strategySwitches.slice(1).forEach((next, i) => {
      expect(strategySwitches[i].compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })

  it('종목 고정 여부는 메타 tickerFixed를 따른다', () => {
    tickerState.infiniteFixed = true
    renderForm()
    // 고정이면 허용값 편집 없이 기본값만 보인다
    expect(screen.queryByRole('switch', { name: '종목 사용자 변경 허용' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: '종목 기본값' })).toBeNull()
  })

  it('서버가 칸별로 거절하면(fieldErrors의 맵 키 경로) 그 칸 아래에 문구를 붙인다', async () => {
    const user = userEvent.setup()
    renderForm(settings, {
      'PUT /api/admin/settings': apiError(400, {
        detail: '운영 설정 값이 올바르지 않습니다.',
        fieldErrors: [{ field: 'strategies[INFINITE].fields.divisionCount', detail: '무한매수 분할 수(divisionCount)는 양수여야 합니다.' }],
      }),
    })
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    expect(await screen.findByText('무한매수 분할 수(divisionCount)는 양수여야 합니다.')).toBeInTheDocument()
    // 폼 아래 한 줄(root)이 아니라 분할 수 칸에 붙는다
    await waitFor(() => expect(screen.getByRole('textbox', { name: '분할 수 추가' })).toHaveAttribute('aria-invalid', 'true'))
  })

  it('renders a toggle for the MOCK broker last', () => {
    renderForm()
    const brokerSwitches = within(screen.getByRole('heading', { name: '증권사 등록' }).closest('section')!).getAllByRole('switch')
    expect(brokerSwitches.at(-1)).toHaveAccessibleName('모의계좌')
  })

  it('restores the last server state when changes are discarded', async () => {
    const user = userEvent.setup()
    renderForm()
    const toggle = screen.getByRole('switch', { name: '토스증권' })
    await user.click(toggle)
    expect(toggle).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: /변경 취소/ }))
    expect(toggle).toBeChecked()
  })

  it('adds string and numeric allowed values through structured rows', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('checkbox', { name: 'USD 허용' }))
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), '40')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ INFINITE: expect.objectContaining({
        fields: expect.objectContaining({
          ticker: expect.objectContaining({ allowedValues: ['SOXL', 'TQQQ', 'USD'] }),
          divisionCount: expect.objectContaining({ allowedValues: [20, 30, 40] }),
        }),
      }) }),
    })))
  })

  it('rejects empty duplicate and malformed added values before save', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    expect(screen.getByRole('alert')).toHaveTextContent('값을 입력하세요.')
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), '30')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    expect(screen.getByRole('alert')).toHaveTextContent('이미 추가된 값입니다.')

    await user.clear(screen.getByRole('textbox', { name: '분할 수 추가' }))
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), 'abc')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    expect(screen.getAllByRole('alert').at(-1)).toHaveTextContent('1 이상의 정수를 입력하세요.')

    // 서버가 정수 필드의 소수를 잘라 저장하므로(2.5 → 2) 화면에서 막는다
    for (const value of ['2.5', '0', '-1']) {
      await user.clear(screen.getByRole('textbox', { name: '분할 수 추가' }))
      await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), value)
      await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
      expect(screen.getAllByRole('alert').at(-1)).toHaveTextContent('1 이상의 정수를 입력하세요.')
    }
    expect(screen.queryByRole('radio', { name: '2.5 기본값' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    expect(puts()).toHaveLength(0)
  })

  it('changes the default through row radios and blocks unchecking the default', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('radio', { name: 'TQQQ 기본값' }))
    await user.click(screen.getByRole('checkbox', { name: 'TQQQ 허용' }))
    expect(screen.getByRole('alert')).toHaveTextContent('기본값은 해제할 수 없습니다.')
    expect(screen.getByRole('checkbox', { name: 'TQQQ 허용' })).toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'SOXL 허용' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ INFINITE: expect.objectContaining({
        fields: expect.objectContaining({
          ticker: expect.objectContaining({ allowedValues: ['TQQQ'], defaultValue: 'TQQQ' }),
        }),
      }) }),
    })))
  })

  it('collapses customizable values to the current default when user changes are disabled', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('switch', { name: '분할 수 사용자 변경 허용' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ INFINITE: expect.objectContaining({
        fields: expect.objectContaining({
          divisionCount: { customizable: false, allowedValues: [20], defaultValue: 20 },
        }),
      }) }),
    })))
  })

  it('edits recurring mode using fixed candidates and forces HOLD when fixed', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('radio', { name: '적립 기본값' }))
    await user.click(screen.getByRole('checkbox', { name: '인출 허용' }))
    await user.click(screen.getByRole('switch', { name: '정기 입출금 방식 사용자 변경 허용' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ VR: expect.objectContaining({
        fields: expect.objectContaining({
          recurringMode: { customizable: false, allowedValues: ['HOLD'], defaultValue: 'HOLD' },
        }),
      }) }),
    })))
  })

  it('keeps editing and saving working after changes are discarded', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 취소/ }))

    await user.click(screen.getByRole('switch', { name: '메리츠증권' }))
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), '40')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    const expected = structuredClone(settings)
    expected.brokers.MERITZ.enabled = false
    expected.strategies.INFINITE.fields.divisionCount!.allowedValues = [20, 30, 40]
    expect(puts()[0].body).toEqual(expected)
  })

  it('does not warn when approval was already disabled on the server', async () => {
    const alreadyDisabled = structuredClone(settings)
    alreadyDisabled.auth.approvalRequired = false
    renderForm(alreadyDisabled)
    expect(screen.queryByText(/가입 승인 대기 상태가 해제/)).not.toBeInTheDocument()
  })

  it('submits benchmark ETF allowed values and default', async () => {
    const user = userEvent.setup()
    renderForm()

    // DCA 픽스처에도 QLD가 있어 복수 매칭 — 벤치마크 섹션이 마지막
    await user.click(screen.getAllByRole('checkbox', { name: 'QLD 허용' }).at(-1)!)
    await user.click(screen.getAllByRole('radio', { name: 'QLD 기본값' }).at(-1)!)
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      benchmarks: {
        etf: { allowedValues: ['SPY', 'QQQ', 'QLD'], defaultValue: 'QLD' },
      },
    })))
  })

  // 전 사용자의 전략 기본값을 바꾸는 요청이다 — 폼 구현이 바뀌어도 나가는 바디 전체가 그대로여야 한다
  it('여러 구역을 함께 편집해 저장하면 요청 바디 전체가 편집 결과와 정확히 같다', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('switch', { name: '관리자 승인 필요' }))
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('switch', { name: '적립식 분할매매' }))
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), '40')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))
    await user.click(screen.getByRole('radio', { name: '40 기본값' }))
    await user.type(screen.getByRole('textbox', { name: '밴드 폭 추가' }), '20')
    await user.click(screen.getByRole('button', { name: '밴드 폭 추가 확정' }))
    await user.click(screen.getAllByRole('checkbox', { name: 'QLD 허용' }).at(-1)!)
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0].body).toEqual({
      auth: { approvalRequired: false },
      brokers: { TOSS: { enabled: false }, MOCK: { enabled: true }, MERITZ: { enabled: true } },
      benchmarks: {
        etf: { allowedValues: ['SPY', 'QQQ', 'QLD'], defaultValue: 'SPY' },
      },
      strategies: {
        INFINITE: { enabled: true, fields: {
          ticker: { customizable: true, allowedValues: ['SOXL', 'TQQQ'], defaultValue: 'SOXL' },
          divisionCount: { customizable: true, allowedValues: [20, 30, 40], defaultValue: 40 },
        } },
        PRIVACY: { enabled: true, fields: { ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' } } },
        VR: { enabled: true, fields: {
          ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
          recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
          bandWidth: { customizable: true, allowedValues: [10, 15, 20], defaultValue: 15 },
          intervalWeeks: { customizable: true, allowedValues: [1, 2], defaultValue: 2 },
        } },
        DCA: { enabled: true, fields: { ticker: { customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } } },
      },
    })
  })

})
