import { z } from 'zod'
import { fmtMoney } from '@shared/lib/format'
import type { Currency } from '@shared/lib/api-schema'
import { VR_INTEGER, VR_POSITIVE } from '@domains/strategy/model/vrFieldMessages'

// VR 투자금 조정 — 칸 이름은 요청 바디 이름 그대로(서버 fieldErrors가 같은 칸에 붙는다). 빈 칸(null)은 바디에서 빠진다
const shares = () => z.number().int(VR_INTEGER).positive(VR_POSITIVE).nullable()
// 서버 DTO가 @Positive라 0은 보내지 않는다 — 0을 넣으면 칸에서 막는다
const amount = () => z.number().positive(VR_POSITIVE).nullable()

// 서버 계약: 주식 편입은 shares·sharePrice를 함께. 셋 중 하나는 있어야 한다
export const vrInjectCapitalFormSchema = z
  .object({ shares: shares(), sharePrice: z.number().positive(VR_POSITIVE).nullable(), depositAmount: amount() })
  .superRefine((v, ctx) => {
    if (v.shares == null && v.sharePrice == null && v.depositAmount == null) {
      ctx.addIssue({ code: 'custom', path: ['shares'], message: '추가할 주식 수나 예수금을 입력하세요.' })
    } else if (v.shares != null && v.sharePrice == null) {
      ctx.addIssue({ code: 'custom', path: ['sharePrice'], message: '주식을 편입하려면 매수단가를 입력하세요.' })
    } else if (v.shares == null && v.sharePrice != null) {
      ctx.addIssue({ code: 'custom', path: ['shares'], message: '편입할 주식 수를 입력하세요.' })
    }
  })

// 서버 계약: amount·shares 중 하나 이상. 장부 예수금·보유 수량은 알 때만 상한으로 거른다(최종 판정은 서버)
export const createVrWithdrawCapitalFormSchema = (ledgerDeposit?: number | null, holdings?: number | null, currency: Currency = 'USD') =>
  z
    .object({ shares: shares(), amount: amount() })
    .superRefine((v, ctx) => {
      if (v.shares == null && v.amount == null) {
        ctx.addIssue({ code: 'custom', path: ['shares'], message: '인출할 주식 수나 예수금을 입력하세요.' })
      }
      if (holdings != null && v.shares != null && v.shares > holdings) {
        ctx.addIssue({ code: 'custom', path: ['shares'], message: `보유 수량 ${holdings}주 이하로 입력하세요.` })
      }
      if (ledgerDeposit != null && v.amount != null && v.amount > ledgerDeposit) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: `장부 예수금 ${fmtMoney(ledgerDeposit, currency)} 이하로 입력하세요.` })
      }
    })
