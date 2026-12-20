import type { EtfBenchmarkSymbol } from '@domains/stats/model/types'

// ETF 안내 박스 기본 문구 — 비교 응답이 없을 때('없음' 선택·응답 전) 데이터 기준을 알린다. 비교 응답이 있으면 서버 quality.notice를 쓴다
export const ETF_BENCHMARK_CURRENCY_NOTICE_FALLBACK =
  'ETF 벤치마크는 USD, 배당을 넣지 않은 종가(분할만 조정) 기준입니다. 원본 시세 차트의 날짜는 미국 거래일입니다.'

export interface EtfBenchmarkContent {
  symbol: EtfBenchmarkSymbol
  label: string
  riskChipLabel: string
  description: string
  // 레버리지·암호자산처럼 상품 고유 위험이 있을 때만 — 통화 기준 안내는 서버 quality.notice가 담당
  riskNotice?: string
}

const ETF_BENCHMARKS: EtfBenchmarkContent[] = [
  {
    symbol: 'SPY',
    label: 'SPY',
    riskChipLabel: '지수추종',
    description: 'S&P 500 지수를 추종하는 대표 ETF입니다.',
  },
  {
    symbol: 'QQQ',
    label: 'QQQ',
    riskChipLabel: '지수추종',
    description: '나스닥100 지수를 추종하는 ETF입니다.',
  },
  {
    symbol: 'QLD',
    label: 'QLD',
    riskChipLabel: '2배 레버리지',
    description: '나스닥100 일일 수익률의 2배를 추종하는 레버리지 ETF입니다.',
    riskNotice: '일일 재조정 방식의 2배 레버리지 상품으로, 변동성이 큰 구간에서 복리효과(decay)로 인해 장기 보유 시 지수 상승분보다 낮은 수익률을 보일 수 있습니다.',
  },
  {
    symbol: 'IBIT',
    label: 'IBIT',
    riskChipLabel: '암호자산',
    description: '비트코인 현물 가격을 추종하는 ETF입니다.',
    riskNotice: '비트코인 가격에 직접 연동되어 변동성이 매우 크며, 전통 자산과 상관관계·위험 특성이 다릅니다.',
  },
  {
    symbol: 'ETHA',
    label: 'ETHA',
    riskChipLabel: '암호자산',
    description: '이더리움 현물 가격을 추종하는 ETF입니다.',
    riskNotice: '이더리움 가격에 직접 연동되어 변동성이 매우 크며, 전통 자산과 상관관계·위험 특성이 다릅니다.',
  },
]

// 표에 없는 심볼은 API가 UI보다 먼저 새 ETF를 내린 경우다 — 소개 없이 심볼만 보인다(meta 심볼은 이미 대문자 티커)
export function getEtfBenchmarkContent(symbol: EtfBenchmarkSymbol): EtfBenchmarkContent {
  return ETF_BENCHMARKS.find((item) => item.symbol === symbol) ?? {
    symbol,
    label: symbol,
    riskChipLabel: '-',
    description: '아직 소개가 준비되지 않은 ETF입니다.',
  }
}
