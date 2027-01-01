'use client'

import { useEffect, useEffectEvent } from 'react'
import { toast } from 'sonner'
import { refreshSession } from '@shared/lib/auth/browserSession'
import { TradeBatchToast, TradeToast } from './TradeToast'
import type { TradeEvent } from '@domains/strategy/trade/model/types'

// 끊기면 1초부터 두 배씩 늘려 30초까지 기다린 뒤 다시 연결한다. 열린 연결이 STABLE_MS 넘게 버텨야 처음 간격으로 돌린다
// (열리자마자 끊기는 배포·재시작 중에 1초마다 다시 붙지 않게)
const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 30_000
const STABLE_MS = 10_000
// 다시 열린 뒤 이만큼 auth-error·끊김 없이 버티면 체결 의존 조회를 다시 받는다(인증 실패도 200 스트림으로 열린 뒤 auth-error가 온다)
const RESYNC_DELAY_MS = 1000
// 잠깐 다른 창·앱으로 갔다 오는 것은 끊지 않는다 — 이만큼 가려져 있어야 닫는다
const HIDDEN_CLOSE_MS = 30_000
// 체결이 몰리면(한 주문이 여러 번에 나눠 체결, 여러 전략이 같은 시각에 체결) 이만큼 모아 토스트 하나·무효화 한 번으로 낸다.
// 계속 들어와도 BATCH_MAX_MS 안에는 한 번 낸다
const BATCH_MS = 800
const BATCH_MAX_MS = 3000

interface Props {
  // 체결로 바뀌는 타 도메인 캐시 무효화 — 체결 도메인 밖이라 앱 셸(screens/shell TradeNotificationBridge)이 주입한다.
  // 몰려 온 체결은 한 번에 넘긴다(BATCH_MS)
  onTrades?: (events: TradeEvent[]) => void
  // 끊겼다가 다시 연결됐을 때 한 번 — 끊긴 동안의 이벤트를 따로 받지 않고 체결 의존 조회를 다시 받는다
  onResync?: () => void
}

// 체결 스트림 구독. 화면이 오래 가려지면 닫고(모바일 백그라운드에서 끊긴 연결을 붙들지 않는다) 다시 보이면 연다.
export function TradeNotificationProvider({ onTrades, onResync }: Props) {
  // 콜백 identity가 바뀌어도 EventSource를 재연결하지 않는다
  const handleTrades = useEffectEvent((events: TradeEvent[]) => onTrades?.(events))
  const handleResync = useEffectEvent(() => onResync?.())

  useEffect(() => {
    let source: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let stable: ReturnType<typeof setTimeout> | undefined
    let resync: ReturnType<typeof setTimeout> | undefined
    let hiddenClose: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let connectedOnce = false
    // 갱신이 거절됐거나 갱신해도 auth-error거나 상태·역할이 바뀌었다 — 다시 보일 때까지 열지 않는다(무한 401 루프 방지). 가려진 사이 토큰이 갱신됐을 수 있어 다시 보이면 한 번 더 시도한다
    let stopped = false
    let refreshing = false
    // 갱신한 뒤 연결이 아직 안정되지 않았다 — 이때 온 auth-error는 갱신으로 풀리지 않는다
    let refreshed = false
    let unmounted = false
    // 모으는 중인 체결 — 연결이 끊겨도 모은 것은 낸다(이미 받은 체결이다)
    let pending: TradeEvent[] = []
    let batchStartedAt = 0
    let flushTimer: ReturnType<typeof setTimeout> | undefined

    function flush() {
      clearTimeout(flushTimer)
      flushTimer = undefined
      const events = pending
      pending = []
      if (events.length === 0) return
      toast.custom(
        () => (events.length === 1 ? <TradeToast event={events[0]} /> : <TradeBatchToast events={events} />),
        { duration: 6000 },
      )
      // 체결로 바뀌는 값은 전부 React Query 키로 조회되므로 무효화만 한다(router.refresh() 불필요 — docs/agents/ui.md "캐시·체결 갱신")
      handleTrades(events)
    }

    function enqueue(event: TradeEvent) {
      if (pending.length === 0) batchStartedAt = Date.now()
      pending.push(event)
      clearTimeout(flushTimer)
      const untilMax = batchStartedAt + BATCH_MAX_MS - Date.now()
      flushTimer = setTimeout(flush, Math.max(0, Math.min(BATCH_MS, untilMax)))
    }

    function close() {
      source?.close()
      source = null
      clearTimeout(retry)
      clearTimeout(stable)
      clearTimeout(resync)
    }

    function connect() {
      close()
      if (stopped || refreshing || document.visibilityState === 'hidden') return
      const es = new EventSource('/api/trades/stream')
      source = es

      es.onopen = () => {
        stable = setTimeout(() => {
          attempt = 0
          refreshed = false
        }, STABLE_MS)
        if (connectedOnce) resync = setTimeout(handleResync, RESYNC_DELAY_MS)
        connectedOnce = true
      }

      es.addEventListener('trade', (e: MessageEvent) => {
        let event: TradeEvent
        try {
          event = JSON.parse(e.data as string)
        } catch {
          return // parse 오류 무시
        }
        enqueue(event)
      })

      es.addEventListener('auth-error', (e: MessageEvent) => {
        close()
        // 상태·역할이 바뀌었다 — 여기서 갱신하면 다음 $api 조회가 401을 받지 않아 화면을 다시 부르지 않는다(fetchWithSession의 reloadOnStale).
        // 갱신과 새로고침을 $api에 맡기고 멈춘다
        if (refreshed || e.data === 'TOKEN_STALE_ROLE') stopped = true
        else void refreshThenConnect()
      })

      // 같은 사용자의 연결이 상한을 넘어 서버가 이 연결을 닫는다. 바로 다시 붙으면 다른 화면을 밀어내 서로 끊기를 되풀이한다.
      // 멈추지는 않는다 — 서버는 이미 닫힌 화면도 한동안 세므로, 화면이 몇 개뿐이어도 밀려날 수 있다
      es.addEventListener('replaced', () => {
        close()
        retry = setTimeout(connect, RECONNECT_MAX_MS)
      })

      es.onerror = reconnectLater
    }

    function reconnectLater() {
      close()
      const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)
      attempt += 1
      retry = setTimeout(connect, delay)
    }

    // 스트림은 $api를 거치지 않아 401 갱신을 여기서 한다. 거절돼도 로그아웃하지 않는다(다음 $api 요청이 맡는다)
    async function refreshThenConnect() {
      refreshing = true
      const outcome = await refreshSession()
      refreshing = false
      if (unmounted) return
      if (outcome === 'ok') {
        refreshed = true
        connect()
      } else if (outcome === 'unavailable') {
        reconnectLater()
      } else {
        stopped = true
      }
    }

    function onVisibilityChange() {
      clearTimeout(hiddenClose)
      if (document.visibilityState === 'hidden') {
        hiddenClose = setTimeout(close, HIDDEN_CLOSE_MS)
        return
      }
      stopped = false
      refreshed = false
      if (!source) connect()
    }

    connect()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      unmounted = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      clearTimeout(hiddenClose)
      clearTimeout(flushTimer)
      // 모으는 사이 이 레이아웃을 떠나면(관리자 화면 등) 토스트는 내지 않되 무효화는 한다 — 이미 받은 체결이다
      if (pending.length > 0) handleTrades(pending)
      pending = []
      close()
    }
  }, [])

  return null
}
