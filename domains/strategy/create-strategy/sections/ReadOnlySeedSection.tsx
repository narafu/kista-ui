import { Amount } from '@shared/ui/Amount'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import { ReadOnlyBox } from '@domains/strategy/ui/ReadOnlyBox'

interface Props {
  ledgerDeposit?: number | null
}

export function ReadOnlySeedSection({ ledgerDeposit }: Props) {
  // initialDeposit은 사이클 시작 금액이라 지금 예수금이 아니다 — 장부 예수금을 보인다
  return (
    <div className="py-[18px] border-b border-border">
      {/* 이 화면에서 못 고칠 뿐 투자금 추가·인출로 바꾼다 — VR은 수정 화면이 없다 */}
      <StrategyFieldLabel hint="예수금은 투자금 추가·인출로 바꿉니다">
        예수금
      </StrategyFieldLabel>

      <ReadOnlyBox>
        <div className="text-sm text-muted-foreground">현재 장부 예수금</div>
        <div className="text-base font-bold text-foreground mt-1">
          {ledgerDeposit != null ? <Amount value={ledgerDeposit} currency="USD" /> : '미설정'}
        </div>
      </ReadOnlyBox>
    </div>
  )
}
