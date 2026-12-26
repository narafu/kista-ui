'use client'

import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { ChannelPicker } from '@domains/user/notification-channel/ChannelPicker'
import { SettingRow } from '@domains/user/ui/SettingRow'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import type { Schema } from '@shared/lib/api-schema'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { AdminNotificationTypeToggle } from './AdminNotificationTypeToggle'
import { AdminTelegramPanel } from './AdminTelegramPanel'

// 이름은 meta(`adminNotificationTypes`)가 준다
const TYPES = [
  { type: 'ERROR', description: '매매·스케줄러 오류, 주문 취소 실패, 투자금 부족', confirmOff: '매매가 멈춰도 모를 수 있습니다.' },
  { type: 'SIGNUP', description: '신규 가입, 자동 승인, 재신청' },
  { type: 'SYSTEM', description: '스케줄러 완료, 휴장 안내, 탈퇴 처리' },
]

/** 로그인한 관리자 자신의 관리자 알림 설정. 개인 알림 설정과 따로이고, 운영 설정 폼의 저장과 상관없이 바로 저장한다 */
export function AdminNotificationSettings() {
  const { data, isError, error } = $api.useQuery('get', '/api/admin/notification-settings')
  return (
    <section>
      <div className="mt-10 mb-6">
        <SectionTitle>관리자 알림</SectionTitle>
        <p className="mt-1 text-sm text-muted-foreground">내가 받을 관리자 알림입니다. 바꾸면 바로 저장됩니다.</p>
      </div>
      <AsyncSection data={data} isError={isError} error={error} errorMessage="관리자 알림 설정을 불러오지 못했습니다.">
        {(settings) => <Content settings={settings} />}
      </AsyncSection>
    </section>
  )
}

function Content({ settings }: { settings: Schema<'AdminNotificationSettingsResponse'> }) {
  const { labelOf } = useMeta()
  const queryClient = useQueryClient()
  // 관리자 수단도 pushEnabled를 바꾼다 — me까지 다시 받아야 기기 등록·해지가 맞는다
  const channelMutation = $api.useMutation('patch', '/api/admin/notification-settings/channel', { meta: { invalidates: ['/api/auth/me'] } })

  return (
    <Surface>
      {settings.noReachableAdmin && (
        <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> 지금 관리자 알림을 받을 수 있는 관리자가 없습니다. 오류가 나도 알림이 가지 않습니다.
        </div>
      )}
      <AdminTelegramPanel hasTelegram={settings.hasTelegram} botUsername={settings.telegramBotUsername} />
      <ChannelPicker
        currentChannel={settings.channel}
        hasTelegram={settings.hasTelegram}
        onChange={(channel) => channelMutation.mutateAsync({ body: { channel } })}
        onDeviceRegistered={() => void invalidateApiPaths(queryClient, ['/api/admin/notification-settings'])}
      />
      <div className="mt-4 divide-y divide-border border-t border-border">
        {TYPES.map(({ type, description, confirmOff }) => {
          const label = labelOf('adminNotificationTypes', type)
          return (
            <SettingRow key={type} title={label} description={description}>
              <AdminNotificationTypeToggle type={type} label={label} enabled={settings.types[type]} locked={settings.channel === 'NONE'} confirmOff={confirmOff} />
            </SettingRow>
          )
        })}
      </div>
    </Surface>
  )
}
