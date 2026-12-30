import type { MetaBundle } from '../model/types'

// api가 잠깐 응답하지 못하면(재시작·blue/green 교체) 레이아웃 전체가 오류 화면이 된다 — 마지막으로 받은 값으로 이만큼 버틴다.
// 메타는 사용자와 무관해(permitAll) 프로세스 하나가 모든 요청에 같은 값을 줘도 된다. 넘으면 오류를 그대로 던진다
const STALE_LIMIT_MS = 10 * 60_000
let lastGood: { meta: MetaBundle; at: number } | undefined

export function rememberMeta(meta: MetaBundle) {
  lastGood = { meta, at: Date.now() }
}

/** 버틸 수 있는 값과 받은 지 몇 초인지 — 없거나 너무 오래됐으면 undefined */
export function fallbackMeta(): { meta: MetaBundle; ageSeconds: number } | undefined {
  if (!lastGood || Date.now() - lastGood.at > STALE_LIMIT_MS) return undefined
  return { meta: lastGood.meta, ageSeconds: Math.round((Date.now() - lastGood.at) / 1000) }
}

/** 테스트끼리 값이 이어지지 않게 vitest.setup.ts가 매 테스트 뒤에 부른다(이 파일은 다른 모듈을 불러오지 않아 setup에서 불러도 된다) */
export function clearMetaFallback() {
  lastGood = undefined
}
