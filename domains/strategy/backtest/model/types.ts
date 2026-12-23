import type { paths } from '@shared/lib/api-types'
import type { Schema } from '@shared/lib/api-schema'

// GET /api/backtest(쿼리 파라미터)로 도는 전략 — DCA는 규칙 목록을 보내야 해서 POST /api/backtest/dca로 따로 돈다
type SeedBacktestType = 'INFINITE' | 'PRIVACY' | 'VR'
export type BacktestType = SeedBacktestType | 'DCA'

// 시드 전략 요청 — 쿼리 파라미터 모양은 생성 스펙(GET /api/backtest)이 정본이다. 미지정 칸은 서버 기본값(램프·재시작 정책 등)
type SeedBacktestQuery = paths['/api/backtest']['get']['parameters']['query']
export type BacktestParams = Omit<SeedBacktestQuery, 'type'> & { type: SeedBacktestType }

// DCA 백테스트 요청 — 본문은 서버 DcaBacktestRequest 그대로, type은 실행 입력을 구분하는 화면 전용 표지(전송 전에 뗀다)
type DcaBacktestBody = Schema<'DcaBacktestRequest'>
export type DcaBacktestParams = DcaBacktestBody & { type: 'DCA' }
export type DcaCashFlowMode = NonNullable<DcaBacktestBody['cashFlowMode']>

// 한 번의 백테스트 실행 입력 — 결과 해석(resultParams)도 이 값으로 한다
export type BacktestRunParams = BacktestParams | DcaBacktestParams

export type BacktestSummary = Schema<'BacktestSummary'>
export type BacktestResult = Schema<'BacktestResponse'>
export type BacktestDcaStats = Schema<'BacktestDcaStats'>
