import { useMeta } from '@domains/meta/providers/MetaProvider'
import { NicknameEditor } from '@domains/user/edit-nickname/NicknameEditor'
import { userStatusColorVar } from '@domains/user/model/status'
import type { User } from '@domains/user/model/types'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

export function ProfileSection({ user }: { user: User | undefined }) {
  const { labelOf } = useMeta()
  return (
    <Surface as="section" id="profile">
      <SectionTitle className="mb-0.5">프로필</SectionTitle>
      <div className="text-sm text-muted-foreground mb-4">카카오 계정 정보를 관리합니다.</div>
      <div className="flex items-center gap-4 mb-4">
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
  )
}
