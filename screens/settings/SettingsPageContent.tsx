'use client'

import { $api } from '@shared/api/client'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { DangerSection } from './DangerSection'
import { NotificationSection } from './NotificationSection'
import { PreferencesSection } from './PreferencesSection'
import { ProfileSection } from './ProfileSection'

export function SettingsPageContent() {
  const { data: user, isError, error } = $api.useQuery('get', '/api/auth/me')

  // 조회 전·실패 때 기본값(토글 켜짐 등)이 실제 설정처럼 보이지 않도록 화면 전체를 로딩·오류로 대체
  return (
    <AsyncSection data={user} isError={isError} error={error} errorMessage="설정을 불러오지 못했습니다.">
      {(me) => (
        <div className="flex flex-col gap-4 reveal-stagger">
          <ProfileSection user={me} />
          <NotificationSection user={me} />
          <PreferencesSection />
          <DangerSection />
        </div>
      )}
    </AsyncSection>
  )
}
