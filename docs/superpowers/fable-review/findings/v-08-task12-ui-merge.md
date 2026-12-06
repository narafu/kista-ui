# 08 태스크 12 — copy·a11y·react-query → ui.md 줄별 처리 (2026-12-06)

원본은 `git show HEAD~1:docs/agents/{copy,a11y,react-query}.md`(이 커밋 직전). "옮김"은 문장 그대로, "줄임"은 뜻을 지키고 줄였다는 뜻이다.

| 원본 | 내용 | 처리 | 이유 |
|---|---|---|---|
| copy:3 | 드리프트만 규칙화 | ui.md 머리말로 옮김 | — |
| copy:5-9 | 종결 패턴 | 옮김 | lint가 못 잡는다 |
| copy:10-12 | 토스트 마침표 레이어별 | 줄임 — 레이어 구분 삭제, 마침표·성공 어미 규칙은 남김, 실패 문구는 전역 `MutationCache`(서버 `detail`) 한 구절 | 06 본문 104행·보정 256행: 02 뒤 레이어 구분이 없어진다. eslint에 토스트 규칙이 없어 규칙 자체는 남긴다 |
| copy:13-15 | 열거 방식, 용어 통일 | 옮김 | — |
| copy:16 | 새 카피 전 grep | 옮김. 명령을 `git grep`으로, "위 토스트 마침표" 예시를 "역할이 다른 정당한 차이"로 | 예시가 가리키던 레이어 규칙이 없어짐 |
| copy:17-23 | 한글 라벨, "종목", `PageHeader` 제목 | 옮김 | — |
| copy:24-25 | 말줄임표, 빈 값 하이픈 | 옮김 | — |
| copy:26 | 훅 `onError` 덮어쓰기 금지(정본 entities.md) | ui.md "서버 상태"로 정본 이동, `entities.md:15`는 경로만 | entities.md는 entities/에서만 로드돼 호출부가 있는 features·widgets에 규칙이 닿지 않는다 |
| a11y:3 | lint·a11y-check 안내 | 옮김 | — |
| a11y:5-9 | aria-label, 대비, RefreshingStatus | 옮김 | — |
| a11y:10 | 표 region 속성 | 줄임 — "`DataList` 밖의 표"로 범위를 좁힘 | `DataList`가 스스로 한다. 남은 표 4개(2026-12-03 사용자 결정)는 강제 수단이 없다 |
| a11y:11-20 | 차트 이름, 가린 금액, 모달 트리거, heading, main, 체크박스 | 옮김 | — |
| a11y:21-23 | 폼(04의 7b) | ui.md "폼" 절로 옮김 | 08 태스크 12 본문 |
| rq:3-5 | 서버 상태 `useState` 복사 금지 | 옮김 | — |
| rq:6 | "`entities/{domain}`에 `hooks/`가 없으면 위반 신호" | 삭제 | S8 뒤 hook을 두지 않는 것이 기본이라 신호가 거꾸로 됐다(`entities.md:14`) |
| rq:7-9 | 낙관적 업데이트, `select`+`refetch` | 옮김 | — |
| rq:10-11 | 오류 화면 `isError && !data` | 줄임 — `AsyncSection`은 스스로 판정, `DataList`의 `isError`는 호출부가 계산. 이유 문장은 남김 | `AsyncSection.tsx:49-53`이 판정한다. `DataList.tsx:42`는 호출부 계산이라 의무가 남는다 |
| rq:12 | `isLoadingError` 대신 쓰는 이유(훅 mock이 `{data,isError}`만 반환) | 삭제 | 07의 6 뒤 화면 테스트가 `mockApi`라 이유가 사라졌다 |
| rq:13 | `data = []` 기본값 금지 | 옮김(예시 `useMemo` 한 구절 삭제) | — |
| rq:14 | 위젯이 기본값 배열만 받으면 판정 불가 | 삭제 | 앞 줄(호출부·훅이 계산해 넘긴다)과 같은 말 |
| rq:15 | 금액 계산 예외 | 옮김 | — |
| rq:16-17 | 무한 쿼리 "더 보기" 실패 | 줄임(두 줄 → 한 줄) | — |
| rq:18 | `Promise.all` `.catch` | 옮김 | — |
