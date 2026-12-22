'use client'

import { AlertTriangle } from 'lucide-react'

import { userStatusColorVar } from '@domains/user/model/status'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { DeleteAccountButton } from '@domains/user/delete-user-account/DeleteAccountButton'
import { TelegramSection } from '@domains/user/telegram-connect/TelegramSection'
import { NotificationSettings } from '@domains/user/notification-channel/NotificationSettings'
import { ThemeCards } from '@domains/user/theme-select/ThemeCards'
import { HideAmountsToggle } from '@domains/user/hide-amounts/HideAmountsToggle'
import { TradingAlertToggle } from '@domains/user/notification-prefs/TradingAlertToggle'
import { NicknameEditor } from '@domains/user/edit-nickname/NicknameEditor'
import { SectionError } from '@shared/ui/SectionError'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'

export function SettingsPageContent() {
  const { labelOf } = useMeta()
  const { data: user, isError } = $api.useQuery('get', '/api/auth/me')
  // 조회 실패 시 기본값(토글 켜짐 등)이 실제 설정처럼 보이지 않도록 화면 전체를 에러로 대체
  if (isError && !user) return <SectionError message="설정을 불러오지 못했습니다." />
  const notificationChannel = user?.notificationChannel ?? (user?.hasTelegram ? 'TELEGRAM' : 'NONE')

  return (
    <div className="flex flex-col gap-[18px] reveal-stagger">
      <Surface as="section" id="profile">
        <SectionTitle className="mb-0.5">프로필</SectionTitle>
        <div className="text-sm text-muted-foreground mb-[18px]">카카오 계정 정보를 관리합니다.</div>
        <div className="flex items-center gap-4 mb-[18px]">
          <span className="size-[60px] rounded-full bg-[#FEE500] grid place-items-center shrink-0">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="#3C1E1E" aria-hidden="true">
              <path d="M12 3C6.5 3 2 6.4 2 10.6c0 2.7 1.9 5 4.7 6.4l-1 3.7c-.1.4.3.7.7.5l4.4-2.9c.4 0 .8.1 1.2.1 5.5 0 10-3.4 10-7.6C22 6.4 17.5 3 12 3z" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="text-base font-bold">{user?.nickname ?? '-'}</div>
            {user?.status && <div className="text-sm font-semibold mt-0.5" style={{ color: userStatusColorVar(user.status) }}>{labelOf('userStatuses', user.status)}</div>}
          </div>
        </div>
        <div className="border-t border-border pt-4">
          <div className="text-sm text-muted-foreground mb-1">닉네임</div>
          <NicknameEditor initialNickname={user?.nickname ?? ''} />
        </div>
      </Surface>

      <Surface as="section" id="notifications">
        <SectionTitle className="mb-0.5">알림</SectionTitle>
        <div className="text-sm text-muted-foreground mb-[18px]">알림 수단과 텔레그램 연결을 설정합니다.</div>
        <TelegramSection hasTelegram={user?.hasTelegram ?? false} telegramBotUsername={user?.telegramBotUsername} currentChannel={notificationChannel} />
        <NotificationSettings currentChannel={notificationChannel} hasTelegram={user?.hasTelegram ?? false} />
        <div className="flex items-center gap-[14px] py-3">
          <div className="flex-1"><div className="text-sm font-bold">매매 알림</div><div className="mt-0.5 text-xs text-muted-foreground">매매 체결 결과 알림</div></div>
          <TradingAlertToggle type="TRADING_ALERT" label="매매 알림" channel={notificationChannel} />
        </div>
        <div className="flex items-center gap-[14px] py-3 border-t border-border">
          <div className="flex-1"><div className="text-sm font-bold">장 시작/마감 알림</div><div className="mt-0.5 text-xs text-muted-foreground">미국 장 개시 및 마감 시 알림</div></div>
          <TradingAlertToggle type="MARKET_ALERT" label="장 시작/마감 알림" channel={notificationChannel} />
        </div>
        <div className="flex items-center gap-[14px] py-3 border-t border-border">
          <div className="flex-1"><div className="text-sm font-bold">가계부 등록 알림</div><div className="mt-0.5 text-xs text-muted-foreground">이번 달 가계부 미등록 시 월말 알림</div></div>
          <TradingAlertToggle type="FINANCE_REMINDER" label="가계부 등록 알림" channel={notificationChannel} />
        </div>
      </Surface>

      <Surface as="section" id="preferences">
        <SectionTitle className="mb-0.5">환경설정</SectionTitle>
        <div className="text-sm text-muted-foreground mb-[18px]">테마와 금액 표시를 설정합니다.</div>
        <div className="text-sm font-semibold text-muted-foreground mb-2">테마</div>
        <ThemeCards />
        <div className="mt-4"><HideAmountsToggle /></div>
      </Surface>

      <section id="danger" className="rounded-xl border border-status-error-border bg-status-error-bg p-6">
        <div className="flex items-center gap-2.5 mb-3"><AlertTriangle className="size-4 text-status-error" /><h2 className="text-sm font-semibold text-status-error">위험 구역</h2></div>
        <p className="text-sm text-muted-foreground mb-4">되돌릴 수 없는 작업입니다.</p>
        <DeleteAccountButton />
      </section>
    </div>
  )
}
