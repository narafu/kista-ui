'use client'

import { createContext, use, useSyncExternalStore } from 'react'
import { AMOUNT_HIDDEN_KEY, parseAmountHidden, serializeAmountHidden } from '@shared/lib/amountHiddenSetting'

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

interface AmountHiddenState {
  // null = 설정을 모름(쿠키가 없는 SSR·hydration 첫 렌더) — 이때도 가린 상태로 렌더해 실제 금액이 깜빡이지 않게 한다
  hidden: boolean | null
  // 가계부 헤더의 "금액 보기"(화면의 금액 전체) — 저장하지 않는 세션 한정 일시 공개
  revealed: boolean
}

/** 서버가 쿠키에서 읽은 설정. 감싸는 곳이 없으면(관리자 화면 등) 모름(null)이다 */
export const SavedAmountHiddenContext = createContext<boolean | null>(null)

// useSyncExternalStore의 서버 스냅샷은 같은 참조여야 한다
const SERVER_UNKNOWN: AmountHiddenState = { hidden: null, revealed: false }
const SERVER_HIDDEN: AmountHiddenState = { hidden: true, revealed: false }
const SERVER_SHOWN: AmountHiddenState = { hidden: false, revealed: false }

function readCookie(): boolean | null {
  const prefix = `${AMOUNT_HIDDEN_KEY}=`
  return parseAmountHidden(document.cookie.split('; ').find((entry) => entry.startsWith(prefix))?.slice(prefix.length))
}

function writeCookie(hidden: boolean) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${AMOUNT_HIDDEN_KEY}=${serializeAmountHidden(hidden)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure}`
}

// localStorage가 정본이다. 값이 없으면(지웠거나 접근 불가) 쿠키를 따르고, 둘 다 없으면 기본값(표시)이다
function readSaved(): boolean {
  let stored: boolean | null = null
  try {
    stored = parseAmountHidden(window.localStorage.getItem(AMOUNT_HIDDEN_KEY))
  } catch {
    // localStorage 접근 불가(프라이빗 모드 등)
  }
  return stored ?? readCookie() ?? false
}

// 금액 감추기 상태 — 계정 설정의 토글(영구, localStorage)과 가계부 헤더 보기 버튼(일시)을 화면의 모든
// `Amount`(shared/ui)가 공유해야 해서 모듈 스토어 + useSyncExternalStore로 둔다.
let state: AmountHiddenState | null = null
const listeners = new Set<() => void>()
let storageListening = false

function getState(): AmountHiddenState {
  if (state) return state
  const hidden = readSaved()
  // 다음 서버 렌더가 같은 값을 읽게 맞추고, 만료도 뒤로 미룬다
  writeCookie(hidden)
  if (!storageListening) {
    window.addEventListener('storage', handleStorage)
    storageListening = true
  }
  state = { hidden, revealed: false }
  return state
}

function setState(next: AmountHiddenState) {
  state = next
  listeners.forEach((listener) => listener())
}

// 다른 브라우저 탭에서 설정을 바꾸면 storage 이벤트가 온다(같은 탭에선 발생하지 않음) — 캐시를 버리고 다시 읽는다.
// key가 null이면 localStorage.clear()라 함께 처리한다. 구독자가 없는 동안(가계부 밖)에도 캐시가 낡지 않도록
// 리스너는 모듈 수명 동안 한 번만 걸고 떼지 않는다.
function handleStorage(event: StorageEvent) {
  // 값이 실제로 바뀐 경우만 — 같은 값 재기록에 이 탭의 일시 공개(revealed)가 풀리지 않게 한다
  if ((event.key !== AMOUNT_HIDDEN_KEY && event.key !== null) || event.newValue === event.oldValue) return
  state = null
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function setAmountHidden(next: boolean) {
  setState({ hidden: next, revealed: false })
  writeCookie(next)
  try {
    window.localStorage.setItem(AMOUNT_HIDDEN_KEY, serializeAmountHidden(next))
  } catch {
    // 이번 세션에서만 토글 유지
  }
}

function setAmountRevealed(next: boolean) {
  setState({ ...getState(), revealed: next })
}

export function useAmountHiddenPreference() {
  const saved = use(SavedAmountHiddenContext)
  const { hidden, revealed } = useSyncExternalStore(subscribe, getState, () =>
    saved === null ? SERVER_UNKNOWN : saved ? SERVER_HIDDEN : SERVER_SHOWN)
  const masked = hidden !== false && !revealed

  return {
    hidden,
    revealed,
    masked,
    setAmountHidden,
    setAmountRevealed,
  }
}
