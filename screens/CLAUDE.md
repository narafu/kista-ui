# screens/ — 화면 조립

화면은 도메인 UI와 `shared/ui`를 직접 import해 조립한다. 화면 사이 import 금지와 승격 기준은 `docs/agents/architecture.md` "범위 구조".

- 가계부 화면(`screens/finance-*`)은 `docs/agents/finance-screens.md`를 먼저 Read한다.
- 전략 화면(`strategy-detail`, 계좌 상세의 전략 탭, 백테스트)은 `docs/agents/strategy.md`를 먼저 Read한다.

@../docs/agents/ui.md
