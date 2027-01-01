## 코드 원칙 — 2026-12 전수조사에서 정한 것

새 코드도 지킨다. lint가 막는 것은 (lint)로 적었다. 나머지는 리뷰가 본다.

### 타입

- `as unknown`, `as never`(`never[]`, `readonly never[]`, `Array<never>` 포함)로 타입 검사를 끄지 않는다(lint). `as unknown`은 하나만 있어도 막는다 — 변수에 담았다가 다시 단언하는 우회도 같다. 스펙이나 폼 타입이 바뀌어도 컴파일이 잡지 못한다. 대신 이렇게 좁힌다
  - 여러 폼이 쓰는 필드 묶음은 제네릭으로 연다 — `PrivacyOrderFields`는 `control: Control<T>`와 칸 이름 함수 `name(f) => FieldPath<T>`를 받는다
  - 판별 유니온 폼에서 한 가지만 그리는 섹션은 그 가지 타입으로 읽는다 — `DcaSection`의 `useFormContext<DcaValues>()`
  - `Object.fromEntries`처럼 키를 잃는 변환 대신 이름대로 옮긴다
  - 메타 문자열(type·ticker)을 스펙 enum으로 넘기는 곳은 보내는 경계 한 곳에 둔다 — `toSpecStrategyRequest`
- 남는 단일 `as`에는 왜 안전한지 한 줄 주석을 단다
- `useAppForm`은 `toPayload`가 없으면 mutation이 폼 값 타입을 그대로 받아야 컴파일된다(오버로드). 단언으로 맞추지 않는다. `useAppForm.types.test.ts`가 지킨다
- 콜백을 받는 인터페이스는 메서드 문법(`mutate(p): void`) 대신 속성 문법(`mutate: (p) => void`)으로 적는다. 메서드 문법은 인자를 느슨하게 비교해 필드가 모자란 값도 통과시킨다

### 스타일

- 고정 크기를 인라인 `style`로 주지 않는다(lint). `size-11`, `h-8` 같은 유틸리티를 쓴다. 변수·식·`calc()`·`var()`처럼 계산하는 값만 `style`에 둔다(따옴표든 템플릿이든 같다)

### 비동기 정리

- 시간 제한(`Promise.race`, `setTimeout`)은 먼저 끝난 쪽이 남은 타이머를 지운다. 포기한 요청은 `queryClient.cancelQueries`로 끊는다
- 화면을 떠나며 버리는 대기 작업(묶어 둔 이벤트 등)은 알림 없이라도 처리한다 — 캐시 무효화를 잃지 않게

### 체결·실시간 이벤트

- 이벤트마다 캐시를 무효화하지 않고 짧게 묶어서 한 번에 한다. 자세한 규칙은 `ui.md` "캐시·체결 갱신"

### 보안 설정

- CSP `connect-src`에는 브라우저가 실제로 부르는 호스트만 둔다. 와일드카드로 넓히지 않고, 새 호스트는 이유와 함께 더한다
- 보안 응답 헤더는 `next.config.ts`에서 고치고 그 테스트로 지킨다
- 실패 로그에는 ProblemDetail `code`처럼 식별용 값만 남긴다. 토큰, 요청·응답 본문, 개인정보는 남기지 않는다

### API 스펙 비교

- 스펙 비교(`npm run spec:drift`)의 알려진 차이(`KNOWN_DIFFERENCES`)에는 끝나는 조건(`until`, 짝 api 배포 번호)과 예정일(`due`, YYYY-MM-DD)을 함께 적는다. 차이가 없어지면 지우고, 예정일이 지났는데 남아 있으면 실패하니 조건을 다시 본다 — 자세한 규칙은 `constraints.md`의 구현 quirk

### 라이브러리 내부에 기대는 코드

- 공개 API 밖에 기대는 코드(RHF `control._names`, Firebase SDK 저장소 이름 등)는 그 동작을 고정하는 테스트를 둔다. 의존성을 올릴 때 그 테스트가 깨지면 동작을 다시 확인한다
