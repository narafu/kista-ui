// 가계부 입력 상한 — kista-api 요청 검증(@Size·@Max·날짜 범위)과 같은 값이다. 넘으면 서버가 400 fieldErrors로 거절하므로
// 입력 칸이 먼저 막는다. 메타에 실리지 않는 값이라 여기 한 곳에 두고, openapi.json의 maxLength·maximum과 같은지
// inputLimits.test.ts가 확인한다(스펙을 다시 만들었는데 값이 바뀌었으면 거기서 깨진다).

// 카테고리명·계좌명·기관·소유자·계좌번호·자산 운용전략
export const FINANCE_NAME_MAX_LENGTH = 50
// 거래·자산·계좌 메모
export const FINANCE_MEMO_MAX_LENGTH = 255
// 거래·자산·예산 금액(원) — 1조 미만
export const FINANCE_AMOUNT_MAX = 999_999_999_999
// 거래일·자산 기준일·예산 적용 기간(YYYY-MM-DD, 양끝 포함) — 날짜 입력의 min·max로 둬 브라우저 검증이 제출을 막는다
export const FINANCE_DATE_MIN = '1900-01-01'
export const FINANCE_DATE_MAX = '2100-12-31'
// 자산 등록 폼 운용전략 추천 목록(설정) — 항목 글자 수·항목 수
export const STRATEGY_SUGGESTION_MAX_LENGTH = 30
export const STRATEGY_SUGGESTION_MAX_COUNT = 20
// 일괄 등록 한 번에 보내는 항목 수 — 자산·거래 각각. 늘리면 deploy/server/caddy/kista-ui.caddy의 본문 상한도 본다
export const BULK_REGISTER_MAX_ITEMS = 500
