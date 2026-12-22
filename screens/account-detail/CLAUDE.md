# screens/account-detail

- **배치는 폭에 따라 하나만 남긴다**: `xl` 미만은 전략·계좌 탭, 이상은 2열이다. 서버는 폭을 몰라 첫 페인트에는 둘 다 보내고 CSS로 고른 뒤(`useMediaQueryOrUnknown`) 하나를 지운다. 둘 다 남기면 모든 조각이 두 번 그려진다.
- **`AccountSummaryCard`가 금액을 직접 조회한다**: 전략 기준은 `ledger-totals`, 증권사 기준은 `portfolio`(MOCK은 조회하지 않음 — `page.tsx` prefetch와 같은 조건). 조회 중·실패는 `-`로 보인다.
