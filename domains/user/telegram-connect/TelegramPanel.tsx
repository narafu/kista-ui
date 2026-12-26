import type { ReactNode } from 'react'
import { Send, Check } from 'lucide-react'
import { Badge } from '@shared/ui/Badge'
import { TelegramConnectForm } from './TelegramConnectForm'
import type { TelegramForm } from './useTelegramForm'

interface Props {
  description: string
  hasTelegram: boolean
  botUsername?: string | null
  /** 연결 폼. 상태는 부모가 갖는다(TelegramConnectForm) */
  form: TelegramForm
  /** 연결된 봇 옆의 해제 버튼 */
  disconnect: ReactNode
}

/** 텔레그램 봇의 연결 상태와 연결 폼. 개인 설정과 관리자 알림 설정이 함께 쓴다 */
export function TelegramPanel({ description, hasTelegram, botUsername, form, disconnect }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {/* 헤더 행: 아이콘 + 타이틀/서브타이틀 + 연결됨 배지 */}
      <div className="flex items-center gap-3">
        <div className="size-[26px] rounded-[6px] bg-[#229ED9] grid place-items-center shrink-0">
          <Send size={14} color="white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold leading-tight">텔레그램 알림</div>
          <div className="text-sm text-muted-foreground mt-0.5">{description}</div>
        </div>
        {hasTelegram && (
          <Badge tone="ok" size="sm" className="gap-1 shrink-0">
            <Check size={10} />
            <span>연결됨</span>
          </Badge>
        )}
      </div>

      {hasTelegram ? (
        <div className="bg-muted rounded-[10px] px-3 py-3">
          <div className="text-sm text-muted-foreground mb-1">연결된 봇</div>
          <div className="flex items-center justify-between gap-3 min-w-0">
            {/* botUsername은 nullable 컬럼이라 레거시 연결은 값이 없을 수 있다 — 로딩 상태가 아니다 */}
            <div className="text-sm font-bold font-mono truncate min-w-0">
              {botUsername ? `@${botUsername}` : '-'}
            </div>
            {disconnect}
          </div>
        </div>
      ) : (
        <TelegramConnectForm form={form} actionsClassName="w-fit" />
      )}
    </div>
  )
}
