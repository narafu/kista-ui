import { z } from 'zod'
import { fmtMoney } from '@shared/lib/format/money'
import { fmtShares } from '@shared/lib/format/number'
import type { Currency } from '@shared/lib/api-schema'
import { VR_INTEGER as INTEGER, VR_POSITIVE as POSITIVE } from '@domains/strategy/model/vrFieldMessages'

// 투자금 조정 — 모든 전략이 같은 칸을 쓴다. 칸 이름은 요청 바디 이름 그대로(서버 fieldErrors가 같은 칸에 붙는다). 빈 칸(null)은 바디에서 빠진다
const shares = () => z.number().int(INTEGER).positive(POSITIVE).nullable()
// 서버 DTO가 @Positive라 0은 보내지 않는다 — 0을 넣으면 칸에서 막는다
const amount = () => z.number().positive(POSITIVE).nullable()

// 서버 계약: 셋 중 하나 이상, 매수단가만 단독 불가. 매수단가 필수 여부는 전략 메타 requiresCapitalSharePrice(false면 비울 때 서버가 현재가)
export const createInjectCapitalFormSchema = (requiresSharePrice: boolean) =>
  z
    .object({ depositAmount: amount(), shares: shares(), sharePrice: amount() })
    .superRefine((v, ctx) => {
      if (v.depositAmount == null && v.shares == null && v.sharePrice == null) {
        ctx.addIssue({ code: 'custom', path: ['depositAmount'], message: '추가할 예수금이나 주식 수를 입력하세요.' })
      } else if (v.shares == null && v.sharePrice != null) {
        ctx.addIssue({ code: 'custom', path: ['shares'], message: '추가할 주식 수를 입력하세요.' })
      } else if (requiresSharePrice && v.shares != null && v.sharePrice == null) {
        ctx.addIssue({ code: 'custom', path: ['sharePrice'], message: '주식을 추가하려면 매수단가를 입력하세요.' })
      }
    })

interface WithdrawLimits {
  ledgerDeposit?: number | null // 장부 예수금 — 인출 가능액의 상한일 뿐(체결 전 매수분은 서버가 추가 차감)
  holdings?: number | null // 보유 수량 — 인출 가능 수량의 상한일 뿐(체결 전 매도분은 서버가 추가 차감)
  keepOneShare?: boolean // VR은 전량 인출 불가
  currency?: Currency
}

// 서버 계약: amount·shares 중 하나 이상. 한도는 알 때만 거른다(최종 판정은 서버)
export const createWithdrawCapitalFormSchema = ({ ledgerDeposit, holdings, keepOneShare = false, currency = 'USD' }: WithdrawLimits = {}) =>
  z
    .object({ amount: amount(), shares: shares() })
    .superRefine((v, ctx) => {
      if (v.amount == null && v.shares == null) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: '인출할 예수금이나 주식 수를 입력하세요.' })
      }
      if (holdings != null && v.shares != null) {
        if (v.shares > holdings) {
          ctx.addIssue({ code: 'custom', path: ['shares'], message: `보유 수량 ${fmtShares(holdings)} 이하로 입력하세요.` })
        } else if (keepOneShare && v.shares === holdings) {
          ctx.addIssue({ code: 'custom', path: ['shares'], message: '보유 주식을 모두 인출할 수 없습니다. 1주 이상 남겨 주세요.' })
        }
      }
      if (ledgerDeposit != null && v.amount != null && v.amount > ledgerDeposit) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: `장부 예수금 ${fmtMoney(ledgerDeposit, currency)} 이하로 입력하세요.` })
      }
    })
