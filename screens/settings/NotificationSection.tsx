import { useMeta } from '@domains/meta/providers/MetaProvider'
import { NotificationSettings } from '@domains/user/notification-channel/NotificationSettings'
import { NotificationTypeToggle } from '@domains/user/notification-prefs/NotificationTypeToggle'
import { TelegramSection } from '@domains/user/telegram-connect/TelegramSection'
import { SettingRow } from '@domains/user/ui/SettingRow'
import type { User } from '@domains/user/model/types'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

// 이름은 meta(`notificationTypes`)가 준다
const ALERTS = [
  { type: 'TRADING_ALERT', description: '하루 매매 결과 요약' },
  { type: 'CYCLE_ALERT', description: '사이클 종료·시작, DCA 미주문' },
  {
    type: 'PROBLEM_ALERT',
    description: '매매 오류, 예수금·수량 부족, 전략 자동 일시정지',
    confirmOff: { title: '문제 알림을 끄시겠습니까?', description: '매매가 멈춰도 모를 수 있습니다.' },
  },
  {
    type: 'API_KEY_ALERT',
    description: '만료 30일·7일 전과 당일',
    confirmOff: { title: 'API 키 만료 알림을 끄시겠습니까?', description: '키가 만료되면 매매가 멈춥니다.' },
  },
  { type: 'MARKET_ALERT', description: '미국 장 개시와 마감' },
  { type: 'FINANCE_REMINDER', description: '이번 달 가계부 미등록 시 월말 알림' },
]

export function NotificationSection({ user }: { user: User }) {
  const { labelOf } = useMeta()
  const hasTelegram = user.hasTelegram ?? false
  const channel = user.notificationChannel ?? (hasTelegram ? 'TELEGRAM' : 'NONE')
  return (
    <Surface as="section" id="notifications">
      <SectionTitle className="mb-0.5">알림</SectionTitle>
      <div className="text-sm text-muted-foreground mb-4">알림 수단과 텔레그램 연결을 설정합니다.</div>
      <TelegramSection hasTelegram={hasTelegram} telegramBotUsername={user.telegramBotUsername} currentChannel={channel} />
      <NotificationSettings currentChannel={channel} hasTelegram={hasTelegram} />
      <div className="mt-4 divide-y divide-border border-t border-border">
        {ALERTS.map(({ type, description, confirmOff }) => (
          <SettingRow key={type} title={labelOf('notificationTypes', type)} description={description}>
            <NotificationTypeToggle type={type} label={labelOf('notificationTypes', type)} channel={channel} confirmOff={confirmOff} />
          </SettingRow>
        ))}
      </div>
    </Surface>
  )
}
