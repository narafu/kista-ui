'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@shared/lib/utils'
import { IconButton } from '@shared/ui/IconButton'

// 비밀 값(증권사 비밀 키·텔레그램 봇 토큰) 입력칸. secretName은 보기 버튼 이름에 쓴다. 보기/숨기기는 폼 값이 아닌 화면 토글이라 입력 안에 상태로 둔다.
// 비밀번호 칸의 autoComplete="off"는 브라우저가 무시하고 저장된 로그인 비밀번호를 채우거나 저장을 권할 수 있다 — new-password로 막는다
interface Props extends Omit<React.ComponentProps<typeof Input>, 'type' | 'autoComplete'> {
  secretName?: string
}

export function SecretInput({ className, secretName = '비밀 키', ...props }: Props) {
  const [showSecret, setShowSecret] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={showSecret ? 'text' : 'password'} maxLength={512} autoComplete="new-password" className={cn('pr-11', className)} />
      <IconButton
        onClick={() => setShowSecret((v) => !v)}
        aria-label={`${secretName} ${showSecret ? '숨기기' : '보기'}`}
        className="absolute right-0 top-1/2 -translate-y-1/2"
      >
        {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </IconButton>
    </div>
  )
}
