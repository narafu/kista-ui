# screens/account-detail

- **배치는 폭에 따라 하나만 남긴다**: `xl` 미만은 전략·계좌 탭, 이상은 2열이다. 서버는 폭을 몰라 첫 페인트에는 둘 다 보내고 CSS로 고른 뒤(`useMediaQueryOrUnknown`) 하나를 지운다. 둘 다 남기면 모든 조각이 두 번 그려진다.
- **`AccountSummaryCard`가 금액을 직접 조회한다**: 전략 기준은 `ledger-totals`, 증권사 기준은 `portfolio`(MOCK은 조회하지 않음 — `page.tsx` prefetch와 같은 조건). 조회 중·실패는 `-`로 보인다.
- **증권사 예수금은 통화별로 나눠 보인다**: 큰 숫자는 달러 예수금(`deposit`, 원화 환산분 없음), 보조 줄은 원화 예수금(`depositKrw`, 원화 그대로 — 0이거나 없으면 숨김). 원화를 달러에 환산해 섞지 않는다(전략 기준 달러와 비교하려고).
