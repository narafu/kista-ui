import { NotificationSettings } from '@domains/user/notification-channel/NotificationSettings'
import { TradingAlertToggle } from '@domains/user/notification-prefs/TradingAlertToggle'
import { TelegramSection } from '@domains/user/telegram-connect/TelegramSection'
import { SettingRow } from '@domains/user/ui/SettingRow'
import type { User } from '@domains/user/model/types'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

const ALERTS = [
  { type: 'TRADING_ALERT', title: '매매 알림', description: '매매 체결 결과 알림' },
  { type: 'MARKET_ALERT', title: '장 시작/마감 알림', description: '미국 장 개시 및 마감 시 알림' },
  { type: 'FINANCE_REMINDER', title: '가계부 등록 알림', description: '이번 달 가계부 미등록 시 월말 알림' },
]

export function NotificationSection({ user }: { user: User }) {
  const hasTelegram = user.hasTelegram ?? false
  const channel = user.notificationChannel ?? (hasTelegram ? 'TELEGRAM' : 'NONE')
  return (
    <Surface as="section" id="notifications">
      <SectionTitle className="mb-0.5">알림</SectionTitle>
      <div className="text-sm text-muted-foreground mb-4">알림 수단과 텔레그램 연결을 설정합니다.</div>
      <TelegramSection hasTelegram={hasTelegram} telegramBotUsername={user.telegramBotUsername} currentChannel={channel} />
      <NotificationSettings currentChannel={channel} hasTelegram={hasTelegram} />
      <div className="mt-4 divide-y divide-border border-t border-border">
        {ALERTS.map(({ type, title, description }) => (
          <SettingRow key={type} title={title} description={description}>
            <TradingAlertToggle type={type} label={title} channel={channel} />
          </SettingRow>
        ))}
      </div>
    </Surface>
  )
}
