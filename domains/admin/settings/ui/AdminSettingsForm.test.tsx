import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { mockApi, type ApiRequest } from '@testing/mockApi'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import type { RuntimeConfig } from '../model/runtimeSettings'
import type { MetaBundle } from '@domains/meta/model/types'
import { AdminSettingsForm } from './AdminSettingsForm'

// 메타(전략별 availableTickers·ETF 벤치마크)를 테스트마다 바꾼다 — renderForm이 renderApp meta로 넘긴다
const tickerState = { INFINITE: [] as string[], DCA: [] as string[], ETF: [] as string[] }
// testMeta.strategyTypes는 비어 있어 이름이 필요한 전략 유형만 라벨을 준다
const metaOverride = (): Partial<MetaBundle> => ({
  strategyTypes: [
    strategyTypeMeta({ code: 'INFINITE', availableTickers: tickerState.INFINITE }),
    strategyTypeMeta({ code: 'DCA', label: '적립식 분할매매', availableTickers: tickerState.DCA }),
    strategyTypeMeta({ code: 'VR', label: '밸류리밸런싱' }),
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

function renderForm(data: RuntimeConfig = settings) {
  server = { current: data }
  const api = mockApi({
    'GET /api/admin/settings': () => server.current as never,
    'PUT /api/admin/settings': (req) => {
      server.current = req.body as RuntimeConfig
      return server.current as never
    },
  })
  const queryClient = createQueryClient()
  queryClient.setQueryData(SETTINGS_KEY, data)
  lastRender = { ...renderApp(<AdminSettingsForm />, { queryClient, meta: metaOverride() }), requests: api.requests }
  return lastRender
}

const puts = () => lastRender.requests.filter((r) => r.method === 'PUT')
const lastPut = () => puts().at(-1)?.body
// 다른 관리자가 저장해 서버값이 바뀐 상황
const pushServer = (data: RuntimeConfig) => {
  server.current = data
  act(() => lastRender.queryClient.setQueryData(SETTINGS_KEY, data))
}

describe('AdminSettingsForm', () => {
  beforeEach(() => {
    tickerState.INFINITE = ['SOXL', 'TQQQ', 'USD']
    tickerState.DCA = ['UPRO', 'QLD', 'BITO', 'EETH']
    tickerState.ETF = ['SPY', 'QQQ', 'QLD', 'IBIT', 'ETHA']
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

  it('지원이 끝난 허용 종목은 표시하고, 기본값을 옮겨 해제하면 저장할 수 있다', async () => {
    const user = userEvent.setup()
    const stale = structuredClone(settings)
    stale.strategies.INFINITE.fields.ticker = { customizable: true, allowedValues: ['SOXL', 'OLD'], defaultValue: 'OLD' }
    renderForm(stale)

    expect(rowsOf('종목', 0)).toEqual(['SOXL', 'TQQQ', 'USD', 'OLD'])
    expect(screen.getByText('지원 중단')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'OLD 기본값' })).toHaveAttribute('aria-disabled', 'true')

    // 변경이 없으면 저장 버튼이 꺼져 있다 — 다른 칸을 바꿔 저장을 시도한다
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('지원하지 않는 종목입니다: OLD. 기본값을 지원 종목으로 바꾼 뒤 허용을 해제하세요.')
    expect(screen.getByRole('checkbox', { name: 'OLD 허용' })).toHaveFocus()
    expect(puts()).toHaveLength(0)

    await user.click(screen.getByRole('checkbox', { name: 'OLD 허용' }))
    expect(screen.getByRole('alert')).toHaveTextContent('기본값은 해제할 수 없습니다.')
    await user.click(screen.getByRole('radio', { name: 'SOXL 기본값' }))
    await user.click(screen.getByRole('checkbox', { name: 'OLD 허용' }))
    expect(screen.queryByRole('checkbox', { name: 'OLD 허용' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    await waitFor(() => expect(lastPut()).toEqual(expect.objectContaining({
      strategies: expect.objectContaining({ INFINITE: expect.objectContaining({
        fields: expect.objectContaining({ ticker: { customizable: true, allowedValues: ['SOXL'], defaultValue: 'SOXL' } }),
      }) }),
    })))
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

  it('저장 시도 뒤 서버값이 바뀌어도 오류 문구와 펼친 전략을 유지한다', async () => {
    const user = userEvent.setup()
    const invalid = { ...settings, strategies: { ...settings.strategies, DCA: { enabled: false, fields: { ticker: { customizable: true, allowedValues: ['UPRO'], defaultValue: 'BITO' } } } } }
    renderForm(invalid)
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    expect(screen.getByText('기본값은 허용값에 포함되어야 합니다.')).toBeInTheDocument()

    const latest = structuredClone(invalid)
    latest.brokers.MERITZ.enabled = false
    pushServer(latest)
    await waitFor(() => expect(screen.getByRole('switch', { name: '메리츠증권' })).not.toBeChecked())
    expect(screen.getByText('기본값은 허용값에 포함되어야 합니다.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).not.toBeNull()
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

  it('런타임 설정에 DCA 키가 없으면 새로고침 안내를 띄우고 저장을 막는다', async () => {
    const user = userEvent.setup()
    const { DCA: _omit, ...legacy } = settings.strategies
    renderForm({ ...settings, strategies: legacy as typeof settings.strategies })
    expect(screen.queryByRole('checkbox', { name: 'BITO 허용' })).toBeNull()
    expect(screen.getByText('설정 정보가 오래되어 저장할 수 없습니다. 페이지를 새로고침해야 합니다.')).toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: '밸류리밸런싱' }))
    expect(screen.getByRole('button', { name: /변경 저장/ })).toBeDisabled()
    expect(puts()).toHaveLength(0)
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
    expect(screen.getAllByRole('alert').at(-1)).toHaveTextContent('올바른 숫자를 입력하세요.')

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

  // 서버값이 바뀌면 편집한 필드만 남고 편집하지 않은 필드는 새 서버값을 따른다(2026-11-13 승인 — 예전엔 편집 중이면 초안 전체를 보존했다)
  it('keeps only edited fields across incoming server data and resets to the latest snapshot', async () => {
    const user = userEvent.setup()
    renderForm()
    const meritz = screen.getByRole('switch', { name: '메리츠증권' })
    await user.click(meritz)
    const latest = structuredClone(settings)
    latest.brokers.TOSS.enabled = false
    pushServer(latest)
    expect(meritz).not.toBeChecked()
    await waitFor(() => expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked())
    await user.click(screen.getByRole('button', { name: /변경 취소/ }))
    expect(screen.getByRole('switch', { name: '메리츠증권' })).toBeChecked()
    expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked()
  })

  it('stops treating an edit as dirty once the server reaches the same value', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('switch', { name: '토스증권' }))

    const same = structuredClone(settings)
    same.brokers.TOSS.enabled = false
    pushServer(same)
    await waitFor(() => expect(screen.getByText('변경 사항이 없습니다.')).toBeInTheDocument())

    pushServer(structuredClone(settings))
    await waitFor(() => expect(screen.getByRole('switch', { name: '토스증권' })).toBeChecked())
    expect(screen.getByText('변경 사항이 없습니다.')).toBeInTheDocument()
  })

  it('keeps an edited allowed-values list whole while other fields follow incoming server data', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('checkbox', { name: 'USD 허용' }))

    const latest = structuredClone(settings)
    latest.strategies.INFINITE.fields.ticker.allowedValues = ['SOXL', 'TQQQ']
    latest.strategies.INFINITE.fields.divisionCount!.allowedValues = [20, 30, 50]
    pushServer(latest)
    await waitFor(() => expect(screen.getByRole('radio', { name: '50 기본값' })).toBeInTheDocument())
    expect(screen.getByRole('checkbox', { name: 'USD 허용' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    const body = puts()[0].body as RuntimeConfig
    expect(body.strategies.INFINITE.fields.ticker.allowedValues).toEqual(['SOXL', 'TQQQ', 'USD'])
    expect(body.strategies.INFINITE.fields.divisionCount!.allowedValues).toEqual([20, 30, 50])
  })

  it('lets collapsed fields follow incoming server data while another strategy is edited', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(screen.getByRole('textbox', { name: '분할 수 추가' }), '40')
    await user.click(screen.getByRole('button', { name: '분할 수 추가 확정' }))

    // DCA는 꺼져 있어 접힌 채라 편집기가 마운트된 적이 없다
    const latest = structuredClone(settings)
    latest.strategies.DCA.fields.ticker.defaultValue = 'QLD'
    pushServer(latest)
    await waitFor(() => expect(screen.getByText('종목 QLD')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    const body = puts()[0].body as RuntimeConfig
    expect(body.strategies.DCA.fields.ticker).toEqual({ customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'QLD' })
    expect(body.strategies.INFINITE.fields.divisionCount!.allowedValues).toEqual([20, 30, 40])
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
