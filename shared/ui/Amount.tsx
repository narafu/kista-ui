'use client'

import { useState } from 'react'
import type { Currency } from '@shared/lib/api-schema'
import { fmtMoneyOrDash, fmtSignedMoney, maskAmount } from '@shared/lib/format/money'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'

interface Props {
  value: number | null | undefined
  currency: Currency
  /** 손익처럼 +/- 부호를 붙인다 */
  signed?: boolean
  /**
   * 가려진 값을 눌러 그 값만 잠깐 보는 버튼을 둔다. 링크 안(버튼 중첩 불가)과 차트 툴팁(포인터가 떠나면 사라짐)은 false.
   */
  revealable?: boolean
}

/** 사용자 자신의 금액. 전역 "금액 감추기" 설정이 켜져 있으면 숫자를 ●로 가린다. 값이 없으면 '-'. */
export function Amount({ value, currency, signed = false, revealable = true }: Props) {
  const { hidden, masked } = useAmountHiddenPreference()
  const [revealed, setRevealed] = useState(false)

  if (value == null) return '-'
  const display = signed ? fmtSignedMoney(value, currency) : fmtMoneyOrDash(value, currency)
  if (!masked) return display

  const maskedContent = (
    <>
      <span aria-hidden>{maskAmount(display)}</span>
      <span className="sr-only">{revealable && hidden ? '금액 보기' : '숨긴 금액'}</span>
    </>
  )
  // 설정을 모르는 동안(쿠키가 없는 서버 렌더·hydration 첫 렌더, hidden === null)엔 버튼 없이 가리기만 한다
  if (!revealable || !hidden) return <span>{maskedContent}</span>

  // 이름이 동작을 말한다(가렸을 때 "금액 보기", 보일 때 "<금액> 숨기기") — aria-pressed와 함께 이름을 바꾸면 동작이 읽히지 않는다.
  // 정렬은 부모를 따른다 — 좁은 칸에서 줄이 바뀌면 버튼 기본값(가운데)이 둘째 줄만 가운데로 모은다
  return (
    <button
      type="button"
      aria-label={revealed ? `${display} 숨기기` : undefined}
      onClick={(e) => {
        e.stopPropagation()
        setRevealed((v) => !v)
      }}
      className="cursor-pointer rounded-sm [text-align:inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {revealed ? display : maskedContent}
    </button>
  )
}
