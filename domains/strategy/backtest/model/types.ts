import type { Schema } from '@shared/lib/api-schema'

// GET /api/backtest(쿼리 파라미터)로 도는 전략 — DCA는 규칙 목록을 보내야 해서 POST /api/backtest/dca로 따로 돈다
type SeedBacktestType = 'INFINITE' | 'PRIVACY' | 'VR'
export type BacktestType = SeedBacktestType | 'DCA'

export interface BacktestParams {
  type: SeedBacktestType
  ticker: string
  from: string
  to: string
  seed: number
  divisionCount?: number
  // INFINITE·PRIVACY 전용 사이클 재시작 정책 — 생략하면 서버가 자동 시작·수익 재투자 100%(전액 이월)로 처리
  cycleAutoStart?: boolean
  cycleReinvestPercent?: number
  vrBandWidth?: number
  vrIntervalWeeks?: number
  vrRecurringAmount?: number
  vrInitialValue?: number
  // VR 램프 — 미지정이면 서버가 운영 전략 등록과 같은 recurringMode별 기본값을 쓴다. 비율 필드는 0~1
  vrInitialGradient?: number
  vrGGraceWeeks?: number
  vrGStepWeeks?: number
  vrGMax?: number
  vrInitialPoolLimitRate?: number
  vrPGraceWeeks?: number
  vrPStepWeeks?: number
  vrPoolLimitFloor?: number
  // 중간부터 시작 — 기존 보유 수량·평단가 (세 전략 공통, 미지정이면 빈 포지션에서 시작)
  initialHoldings?: number
  initialAvgPrice?: number
}

// DCA 백테스트 요청 — 본문은 서버 DcaBacktestRequest 그대로, type은 실행 입력을 구분하는 화면 전용 표지(전송 전에 뗀다)
type DcaBacktestBody = Schema<'DcaBacktestRequest'>
export type DcaBacktestParams = DcaBacktestBody & { type: 'DCA' }
export type DcaCashFlowMode = NonNullable<DcaBacktestBody['cashFlowMode']>

// 한 번의 백테스트 실행 입력 — 결과 해석(resultParams)도 이 값으로 한다
export type BacktestRunParams = BacktestParams | DcaBacktestParams

export type BacktestSummary = Schema<'BacktestSummary'>
export type BacktestResult = Schema<'BacktestResponse'>
export type BacktestDcaStats = Schema<'BacktestDcaStats'>
