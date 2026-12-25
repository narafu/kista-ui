// "금액 감추기" 설정의 저장 형식 — 브라우저 스토어(use-amount-hidden)와 서버 레이아웃이 함께 쓴다.
// 정본은 localStorage이고 쿠키는 서버 렌더가 읽는 사본이다. 비밀값이 아니라 브라우저 화면 설정이라 로그아웃해도 지우지 않는다.
export const AMOUNT_HIDDEN_KEY = 'kista-amount-hidden'

/** '1' 감춤, '0' 보임, 그 밖은 모름(null) */
export function parseAmountHidden(raw: string | null | undefined): boolean | null {
  return raw === '1' ? true : raw === '0' ? false : null
}

export const serializeAmountHidden = (hidden: boolean) => (hidden ? '1' : '0')
