import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { TradeNotificationProvider } from './TradeNotificationProvider'
import type { TradeEvent } from '@domains/strategy/trade/model/types'
import { TOAST_LAYER_CLASS, TradeBatchToast, TradeToast } from './TradeToast'
import type { RefreshOutcome } from '@shared/lib/auth/browserSession'

const { refreshMock, toastCustomMock, refreshSessionMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(), toastCustomMock: vi.fn(), refreshSessionMock: vi.fn<() => Promise<RefreshOutcome>>(),
}))

// 체결 시 서버 렌더 재요청(router.refresh)을 하지 않는다는 회귀 방지용
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

vi.mock('sonner', () => ({
  toast: { custom: toastCustomMock },
}))

vi.mock('@shared/lib/auth/browserSession', () => ({ refreshSession: refreshSessionMock }))

// vitest.setup.ts의 MockEventSource 참조
declare const EventSource: {
  instances: Array<{
    url: string
    close: () => void
    emit: (type: string, data: string) => void
    onopen: ((e: Event) => void) | null
    onerror: ((e: Event) => void) | null
  }>
}

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('TradeNotificationProvider', () => {
  beforeEach(() => {
    refreshMock.mockClear()
    toastCustomMock.mockClear()
    refreshSessionMock.mockReset().mockResolvedValue('rejected')
    EventSource.instances = []
  })

  it('마운트 시 /api/trades/stream을 구독한다', () => {
    render(<TradeNotificationProvider />)

    expect(EventSource.instances).toHaveLength(1)
    expect(EventSource.instances[0].url).toBe('/api/trades/stream')
  })

  describe('체결 모으기', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    const event = (ticker: string): TradeEvent => ({ kind: 'BUY', ticker, time: '2026-01-01T00:00:00Z', accountNickname: '계좌1' })

    it('trade 이벤트를 0.8초 모아 toast를 표시하고 라우트는 refresh하지 않는다', () => {
      render(<TradeNotificationProvider />)
      EventSource.instances[0].emit('trade', JSON.stringify(event('TQQQ')))

      expect(toastCustomMock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(800)
      expect(toastCustomMock).toHaveBeenCalledTimes(1)
      expect(toastCustomMock).toHaveBeenCalledWith(expect.any(Function), { duration: 6000, className: TOAST_LAYER_CLASS })
      expect(refreshMock).not.toHaveBeenCalled()
    })

    it('한 건이면 그 체결 토스트를, 몰려 오면 건수 토스트 하나를 낸다', () => {
      render(<TradeNotificationProvider />)
      const source = EventSource.instances[0]
      source.emit('trade', JSON.stringify(event('TQQQ')))
      vi.advanceTimersByTime(800)
      render(<>{toastCustomMock.mock.calls[0][0]()}</>)
      expect(screen.getByText('매수 체결')).toBeInTheDocument()

      for (const ticker of ['SOXL', 'QLD', 'UPRO', 'TECL']) source.emit('trade', JSON.stringify(event(ticker)))
      vi.advanceTimersByTime(800)
      expect(toastCustomMock).toHaveBeenCalledTimes(2)
      render(<>{toastCustomMock.mock.calls[1][0]()}</>)
      expect(screen.getByText('체결 알림 4건')).toBeInTheDocument()
      expect(screen.getByText('외 1건')).toBeInTheDocument()
    })

    it('모은 체결을 주입된 onTrades에 한 번에 넘긴다', () => {
      const onTrades = vi.fn()
      render(<TradeNotificationProvider onTrades={onTrades} />)
      const source = EventSource.instances[0]
      source.emit('trade', JSON.stringify(event('TQQQ')))
      vi.advanceTimersByTime(500)
      source.emit('trade', JSON.stringify(event('SOXL')))
      vi.advanceTimersByTime(799)
      expect(onTrades).not.toHaveBeenCalled()

      vi.advanceTimersByTime(1)
      expect(onTrades).toHaveBeenCalledTimes(1)
      expect(onTrades).toHaveBeenCalledWith([event('TQQQ'), event('SOXL')])
    })

    it('계속 들어와도 3초 안에는 한 번 낸다', () => {
      const onTrades = vi.fn()
      render(<TradeNotificationProvider onTrades={onTrades} />)
      const source = EventSource.instances[0]
      for (let i = 0; i < 6; i += 1) {
        source.emit('trade', JSON.stringify(event(`T${i}`)))
        vi.advanceTimersByTime(500)
      }
      expect(onTrades).toHaveBeenCalledTimes(1)
      expect(onTrades.mock.calls[0][0]).toHaveLength(6)
    })

    it('모으는 사이 언마운트하면 그 자리에서 토스트와 무효화를 한 번씩 낸다', () => {
      const onTrades = vi.fn()
      const { unmount } = render(<TradeNotificationProvider onTrades={onTrades} />)
      EventSource.instances[0].emit('trade', JSON.stringify(event('TQQQ')))
      unmount()
      expect(onTrades).toHaveBeenCalledWith([event('TQQQ')])
      vi.advanceTimersByTime(3000)
      expect(onTrades).toHaveBeenCalledTimes(1)
      expect(toastCustomMock).toHaveBeenCalledTimes(1)
    })

    it('모은 체결이 없으면 언마운트해도 토스트를 내지 않는다', () => {
      const { unmount } = render(<TradeNotificationProvider />)
      unmount()
      expect(toastCustomMock).not.toHaveBeenCalled()
    })

    it('모으는 사이 레이아웃을 떠나도 루트 Toaster에 실패 토스트가 남는다', async () => {
      const sonner = await vi.importActual<typeof import('sonner')>('sonner')
      toastCustomMock.mockImplementationOnce(sonner.toast.custom)
      const page = (inMain: boolean) => <>{inMain && <TradeNotificationProvider />}<sonner.Toaster /></>
      const { rerender } = render(page(true))
      EventSource.instances[0].emit('trade', JSON.stringify({ ...event('TQQQ'), kind: 'FAIL', message: '예수금이 부족합니다' }))

      rerender(page(false))
      await act(() => vi.advanceTimersByTimeAsync(1000))
      expect(screen.getByText('실패')).toBeInTheDocument()
      expect(screen.getByText('예수금이 부족합니다')).toBeInTheDocument()
    })

    it('묶음 토스트는 실패를 앞에 두고 사유를 보인다', () => {
      render(<TradeNotificationProvider />)
      const source = EventSource.instances[0]
      for (const ticker of ['SOXL', 'QLD', 'UPRO']) source.emit('trade', JSON.stringify(event(ticker)))
      source.emit('trade', JSON.stringify({ ...event('TQQQ'), kind: 'FAIL', message: '예수금이 부족합니다' }))
      vi.advanceTimersByTime(800)
      render(<>{toastCustomMock.mock.calls[0][0]()}</>)
      expect(screen.getByText('실패')).toBeInTheDocument()
      expect(screen.getByText('예수금이 부족합니다')).toBeInTheDocument()
      expect(screen.getByText('외 1건')).toBeInTheDocument()
    })
  })

  it('onTrades가 바뀌어도 SSE를 재연결하지 않는다', () => {
    const { rerender } = render(<TradeNotificationProvider onTrades={vi.fn()} />)
    rerender(<TradeNotificationProvider onTrades={vi.fn()} />)

    expect(EventSource.instances).toHaveLength(1)
  })

  it('trade 이벤트 payload가 JSON parse 불가면 무시하고 예외를 던지지 않는다', () => {
    render(<TradeNotificationProvider />)
    const source = EventSource.instances[0]

    expect(() => source.emit('trade', '{not-json')).not.toThrow()
    expect(toastCustomMock).not.toHaveBeenCalled()
    expect(refreshMock).not.toHaveBeenCalled()
  })

  it('auth-error 수신 시 연결을 닫는다 (재연결 중단)', () => {
    render(<TradeNotificationProvider />)
    const source = EventSource.instances[0]
    const closeSpy = vi.spyOn(source, 'close')

    source.emit('auth-error', '')

    expect(closeSpy).toHaveBeenCalled()
  })

  it('언마운트 시 EventSource 연결을 닫는다', () => {
    const { unmount } = render(<TradeNotificationProvider />)
    const source = EventSource.instances[0]
    const closeSpy = vi.spyOn(source, 'close')

    unmount()

    expect(closeSpy).toHaveBeenCalled()
  })

  describe('끊김 메우기', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      setVisibility('visible')
      vi.useRealTimers()
    })

    it('잠깐 가려진 것은 끊지 않고, 30초 넘게 가려지면 닫는다', () => {
      render(<TradeNotificationProvider />)
      const closeSpy = vi.spyOn(EventSource.instances[0], 'close')

      setVisibility('hidden')
      vi.advanceTimersByTime(29_999)
      setVisibility('visible')
      vi.advanceTimersByTime(60_000)
      expect(closeSpy).not.toHaveBeenCalled()

      setVisibility('hidden')
      vi.advanceTimersByTime(30_000)
      expect(closeSpy).toHaveBeenCalled()
    })

    it('다시 보이면 재연결하고, 열려서 버티면 체결 의존 조회를 한 번 다시 받는다', () => {
      const onResync = vi.fn()
      render(<TradeNotificationProvider onResync={onResync} />)
      EventSource.instances[0].onopen?.(new Event('open'))
      vi.advanceTimersByTime(5_000)
      expect(onResync).not.toHaveBeenCalled() // 첫 연결은 서버가 막 채운 값이라 다시 받지 않는다

      setVisibility('hidden')
      vi.advanceTimersByTime(30_000)
      setVisibility('visible')

      expect(EventSource.instances).toHaveLength(2)
      EventSource.instances[1].onopen?.(new Event('open'))
      expect(onResync).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1_000)
      expect(onResync).toHaveBeenCalledTimes(1)
    })

    it('다시 열리자마자 auth-error가 오면 다시 받지 않는다', () => {
      const onResync = vi.fn()
      render(<TradeNotificationProvider onResync={onResync} />)
      EventSource.instances[0].onopen?.(new Event('open'))
      EventSource.instances[0].onerror?.(new Event('error'))
      vi.advanceTimersByTime(1_000)

      EventSource.instances[1].onopen?.(new Event('open'))
      EventSource.instances[1].emit('auth-error', '')
      vi.advanceTimersByTime(5_000)

      expect(onResync).not.toHaveBeenCalled()
    })

    it('끊기면 간격을 늘려 다시 연결한다(1초, 2초 …) — 열리자마자 끊기면 간격을 되돌리지 않는다', () => {
      render(<TradeNotificationProvider />)

      EventSource.instances[0].onerror?.(new Event('error'))
      vi.advanceTimersByTime(999)
      expect(EventSource.instances).toHaveLength(1)
      vi.advanceTimersByTime(1)
      expect(EventSource.instances).toHaveLength(2)

      EventSource.instances[1].onopen?.(new Event('open'))
      EventSource.instances[1].onerror?.(new Event('error'))
      vi.advanceTimersByTime(1999)
      expect(EventSource.instances).toHaveLength(2)
      vi.advanceTimersByTime(1)
      expect(EventSource.instances).toHaveLength(3)
    })

    it('서버가 5분마다 끊으면 매번 1초 뒤에 다시 연결한다', () => {
      render(<TradeNotificationProvider />)
      for (let i = 0; i < 3; i++) {
        EventSource.instances[i].onopen?.(new Event('open'))
        vi.advanceTimersByTime(5 * 60_000)
        EventSource.instances[i].onerror?.(new Event('error'))
        vi.advanceTimersByTime(1_000)
        expect(EventSource.instances).toHaveLength(i + 2)
      }
    })

    describe('replaced(같은 사용자의 연결이 많아 서버가 밀어냄)', () => {
      it('바로 다시 붙지 않고 30초 뒤에 연결한다', () => {
        render(<TradeNotificationProvider />)
        EventSource.instances[0].onopen?.(new Event('open'))
        const closeSpy = vi.spyOn(EventSource.instances[0], 'close')

        EventSource.instances[0].emit('replaced', 'connection-limit')
        expect(closeSpy).toHaveBeenCalled()
        vi.advanceTimersByTime(29_999)
        expect(EventSource.instances).toHaveLength(1)
        vi.advanceTimersByTime(1)
        expect(EventSource.instances).toHaveLength(2)
      })

      it('기다리는 동안 가려졌다 다시 보이면 바로 한 번만 연결한다', () => {
        render(<TradeNotificationProvider />)
        EventSource.instances[0].emit('replaced', 'connection-limit')

        setVisibility('hidden')
        setVisibility('visible')
        expect(EventSource.instances).toHaveLength(2)
        vi.advanceTimersByTime(60_000)
        expect(EventSource.instances).toHaveLength(2)
      })
    })

    describe('auth-error', () => {
      const authError = async (index: number) => {
        EventSource.instances[index].onopen?.(new Event('open'))
        EventSource.instances[index].emit('auth-error', '')
        await vi.advanceTimersByTimeAsync(0) // 갱신 결과까지
      }

      it('세션을 갱신하고 바로 다시 연결한다', async () => {
        refreshSessionMock.mockResolvedValue('ok')
        render(<TradeNotificationProvider />)
        await authError(0)

        expect(refreshSessionMock).toHaveBeenCalledTimes(1)
        expect(EventSource.instances).toHaveLength(2)
      })

      it('갱신한 뒤 안정되기 전에 또 오면 갱신하지 않고 멈춘다', async () => {
        refreshSessionMock.mockResolvedValue('ok')
        render(<TradeNotificationProvider />)
        await authError(0)
        await authError(1)
        await vi.advanceTimersByTimeAsync(60_000)

        expect(refreshSessionMock).toHaveBeenCalledTimes(1)
        expect(EventSource.instances).toHaveLength(2)
      })

      it('갱신한 연결이 안정된 뒤 다시 만료되면 또 갱신한다', async () => {
        refreshSessionMock.mockResolvedValue('ok')
        render(<TradeNotificationProvider />)
        await authError(0)
        EventSource.instances[1].onopen?.(new Event('open'))
        await vi.advanceTimersByTimeAsync(10_000)
        await authError(1)

        expect(refreshSessionMock).toHaveBeenCalledTimes(2)
        expect(EventSource.instances).toHaveLength(3)
      })

      it('갱신 결과를 모르면 재연결 간격을 늘려 가며 다시 시도한다', async () => {
        refreshSessionMock.mockResolvedValue('unavailable')
        render(<TradeNotificationProvider />)
        await authError(0)
        await vi.advanceTimersByTimeAsync(999)
        expect(EventSource.instances).toHaveLength(1)
        await vi.advanceTimersByTimeAsync(1)
        expect(EventSource.instances).toHaveLength(2)

        await authError(1)
        expect(refreshSessionMock).toHaveBeenCalledTimes(2)
        await vi.advanceTimersByTimeAsync(1999)
        expect(EventSource.instances).toHaveLength(2)
        await vi.advanceTimersByTimeAsync(1)
        expect(EventSource.instances).toHaveLength(3)
      })

      it('갱신이 거절되면 멈추고, 다시 보이면 한 번 더 시도한다(가려진 사이 토큰이 갱신됐을 수 있다)', async () => {
        render(<TradeNotificationProvider />)
        await authError(0)
        await vi.advanceTimersByTimeAsync(60_000)
        expect(EventSource.instances).toHaveLength(1)

        setVisibility('hidden')
        setVisibility('visible')

        expect(EventSource.instances).toHaveLength(2)
      })

      it('상태·역할이 바뀐 거절이면 갱신하지 않고 멈춘다 — $api가 갱신하고 화면을 다시 부르게 둔다', async () => {
        refreshSessionMock.mockResolvedValue('ok')
        render(<TradeNotificationProvider />)
        EventSource.instances[0].emit('auth-error', 'TOKEN_STALE_ROLE')
        await vi.advanceTimersByTimeAsync(60_000)

        expect(refreshSessionMock).not.toHaveBeenCalled()
        expect(EventSource.instances).toHaveLength(1)
      })

      describe('갱신을 기다리는 동안', () => {
        let finish: (outcome: RefreshOutcome) => void
        beforeEach(() => {
          refreshSessionMock.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        })

        it.each(['ok', 'unavailable'] as const)('언마운트되면 연결하지 않는다 (%s)', async (outcome) => {
          const { unmount } = render(<TradeNotificationProvider />)
          await authError(0)
          unmount()
          finish(outcome)
          await vi.advanceTimersByTimeAsync(60_000)

          expect(EventSource.instances).toHaveLength(1)
        })

        it('가려지면 연결하지 않고, 다시 보이면 연결한다', async () => {
          render(<TradeNotificationProvider />)
          await authError(0)
          setVisibility('hidden')
          finish('ok')
          await vi.advanceTimersByTimeAsync(60_000)
          expect(EventSource.instances).toHaveLength(1)

          setVisibility('visible')
          expect(EventSource.instances).toHaveLength(2)
        })

        it('가려졌다 다시 보여도 갱신이 끝난 뒤 한 번만 연결한다', async () => {
          render(<TradeNotificationProvider />)
          await authError(0)
          setVisibility('hidden')
          setVisibility('visible')
          expect(EventSource.instances).toHaveLength(1)

          finish('ok')
          await vi.advanceTimersByTimeAsync(0)
          expect(EventSource.instances).toHaveLength(2)
        })
      })
    })
  })
})

describe('TradeToast 면', () => {
  // toast.custom은 sonner의 배경을 입히지 않는다 — 없으면 뒤 화면 글자와 겹친다
  it('한 건·묶음 토스트 모두 배경과 테두리를 직접 준다', () => {
    const base: TradeEvent = { kind: 'BUY', ticker: 'SOXL', time: '2026-10-24T00:00:00Z', accountNickname: '내 계좌' }
    const { container: single } = render(<TradeToast event={base} />)
    const { container: batch } = render(<TradeBatchToast events={[base, base]} />)
    for (const root of [single.firstElementChild, batch.firstElementChild]) {
      expect(root).toHaveClass('bg-popover', 'border', 'shadow-lg')
      // 접힌 채 앞 토스트 뒤에 깔리면 sonner가 맞춘 높이를 따르고 내용을 숨긴다 — 없으면 앞 토스트 밖으로 글자가 삐져나온다
      expect(root).toHaveClass('h-full', 'overflow-hidden', '[[data-front=false][data-expanded=false]_&>*]:opacity-0')
    }
  })
})

describe('TradeToast 가격 통화', () => {
  const base: TradeEvent = { kind: 'BUY', ticker: 'SOXL', quantity: 1, price: 20, time: '2026-10-24T00:00:00Z', accountNickname: '내 계좌' }
  it('currency가 없으면 달러로 표시한다', () => {
    render(<TradeToast event={{ ...base, price: 87.4 }} />)
    expect(screen.getByText(/@ \$87\.40/)).toBeInTheDocument()
  })
  it('수량은 주 단위로 표시한다', () => {
    render(<TradeToast event={{ ...base, quantity: 3 }} />)
    expect(screen.getByText(/^SOXL 3주 @/)).toBeInTheDocument()
  })
})

describe('TradeBatchToast', () => {
  const base: TradeEvent = { kind: 'BUY', ticker: 'SOXL', quantity: 3, price: 50.1, time: '2026-10-24T00:00:00Z', accountNickname: '내 계좌' }
  const fail: TradeEvent = { kind: 'FAIL', ticker: 'TQQQ', time: '2026-10-24T00:00:00Z', accountNickname: '내 계좌', message: '예수금이 부족합니다' }

  it('나눠 체결된 줄은 체결가로 구분되고, 통화가 없으면 달러다', () => {
    render(<TradeBatchToast events={[base, { ...base, price: 50.12, currency: null }, { ...base, ticker: '005930', price: 71000, currency: 'KRW' }]} />)
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lines[0]).toContain('SOXL 3주 @ $50.10')
    expect(lines[1]).toContain('SOXL 3주 @ $50.12')
    expect(lines[2]).toContain('005930 3주 @ 71,000원')
  })

  it.each([
    { name: '숨은 건이 모두 실패면 실패 건수로', events: [fail, fail, fail, fail, fail], text: '외 실패 2건' },
    { name: '숨은 건에 실패가 섞이면 전체와 실패 건수를 함께', events: [base, fail, fail, fail, fail, base], text: '외 3건 (실패 1건 포함)' },
    { name: '숨은 실패가 없으면 건수만', events: [base, base, base, fail, base], text: '외 2건' },
  ])('$name 알린다', ({ events, text }) => {
    const { container } = render(<TradeBatchToast events={events} />)
    expect(container.querySelector('ul + p')).toHaveTextContent(new RegExp(`^${text.replace(/[()]/g, '\\$&')}$`))
  })
})
