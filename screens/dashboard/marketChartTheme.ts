import { TickMarkType, type Time } from 'lightweight-charts'
import { roundDecimal } from '@shared/lib/format/number'
import { fmtMonthDay } from '@shared/lib/format/date'

// 시장 차트(lightweight-charts)의 색·눈금 — CSS 변수를 차트가 읽는 rgba로 바꾸고 날짜 눈금을 한글로 맞춘다

// 캔들이 상승 빨강(--pos)·하락 파랑(--neg)이라 겹치지 않는 금·초록·자주 계열 자산 팔레트를 쓰고(남색 4번은 RSI), 장기선 MA200은 회색으로 한 발 물린다
export const MA_LINES = [
  { period: 20, key: 'sma20', colorVar: '--asset-series-3' },
  { period: 50, key: 'sma50', colorVar: '--asset-series-5' },
  { period: 120, key: 'sma120', colorVar: '--asset-series-6' },
  { period: 200, key: 'sma200', colorVar: '--muted-foreground' },
] as const // key = 서버 캔들의 SMA 필드(주식분할 조정(SPLIT) 종가 기준)
// 기본선은 무채색 — 과매수·과매도 구간만 pos/neg로 칠해 색 자체가 신호가 되게 한다(남색 기본선은 neg 파랑과 1.2~1.4:1로 붙었다)
const RSI_COLOR_VAR = '--muted-foreground'

// 서버 캔들 날짜('YYYY-MM-DD')는 차트 안에서 BusinessDay 객체로 바뀌어 돌아온다 — 세 형태를 모두 'YYYY-MM-DD'로 되돌린다
export function timeToDateStr(time: Time): string {
  if (typeof time === 'string') return time
  if (typeof time === 'number') return new Date(time * 1000).toISOString().slice(0, 10)
  return `${time.year}-${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}`
}

// 축 눈금을 앱의 다른 차트(공포탐욕 "11. 15.")와 같은 한글 표기로 맞춘다 — 기본값은 영어 월(Nov·Dec)이다
export function tickMarkLabel(time: Time, type: TickMarkType): string {
  const dateStr = timeToDateStr(time)
  if (type === TickMarkType.Year) return `${dateStr.slice(0, 4)}년`
  if (type === TickMarkType.Month) return `${Number(dateStr.slice(5, 7))}월`
  return fmtMonthDay(dateStr)
}

// 가격 자릿수는 가격대로 정한다 — 800.00처럼 큰 값의 소수 2자리는 축을 무겁게 하고 아래 눈금이 잘린다
export function pricePrecision(lastClose: number): number {
  if (lastClose >= 1000) return 0
  if (lastClose >= 100) return 1
  return 2
}

// Chrome 111+에서 getComputedStyle이 oklch를 lab() 형태로 반환하며 lightweight-charts가 파싱하지 못함.
// Canvas 픽셀 readback으로 항상 rgba()로 변환.
function toRgba(cssColor: string): string {
  if (cssColor.startsWith('rgb')) return cssColor
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = cssColor
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return `rgba(${r},${g},${b},${roundDecimal(a / 255, 3)})`
}

function readVar(varName: string, prop: 'color' | 'background-color' = 'color'): string {
  const el = document.createElement('div')
  el.style.setProperty(prop, `var(${varName})`)
  document.body.appendChild(el)
  const raw = prop === 'color' ? getComputedStyle(el).color : getComputedStyle(el).backgroundColor
  el.remove()
  return toRgba(raw)
}

export function readChartColors() {
  return {
    // 카드(Surface)와 같은 배경 — --background를 쓰면 다크에서 카드 안에 더 어두운 사각형이 생긴다
    background: readVar('--card', 'background-color'),
    foreground: readVar('--foreground'),
    mutedForeground: readVar('--muted-foreground'),
    border: readVar('--border'),
    pos: readVar('--pos'),
    neg: readVar('--neg'),
    maLines: MA_LINES.map(({ colorVar }) => readVar(colorVar)),
    rsi: readVar(RSI_COLOR_VAR),
  }
}
