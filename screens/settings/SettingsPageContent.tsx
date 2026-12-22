'use client'

import { $api } from '@shared/api/client'
import { SectionError } from '@shared/ui/SectionError'
import { DangerSection } from './DangerSection'
import { NotificationSection } from './NotificationSection'
import { PreferencesSection } from './PreferencesSection'
import { ProfileSection } from './ProfileSection'

export function SettingsPageContent() {
  const { data: user, isError } = $api.useQuery('get', '/api/auth/me')
  // 조회 실패 시 기본값(토글 켜짐 등)이 실제 설정처럼 보이지 않도록 화면 전체를 에러로 대체
  if (isError && !user) return <SectionError message="설정을 불러오지 못했습니다." />

  return (
    <div className="flex flex-col gap-4 reveal-stagger">
      <ProfileSection user={user} />
      <NotificationSection user={user} />
      <PreferencesSection />
      <DangerSection />
    </div>
  )
}
