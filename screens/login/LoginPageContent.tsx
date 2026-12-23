'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { GlassCard } from '@shared/ui/glass-card/GlassCard'
import { Spinner } from '@shared/ui/Spinner'
import { safeRedirectPath } from '@shared/lib/auth/redirectPath'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { ApprovalNotice } from '@screens/login/ApprovalNotice'

const ERROR_MESSAGES: Record<string, string> = {
  cancelled: '카카오 로그인을 취소했습니다.',
  no_code: '로그인 처리 중 오류가 발생했습니다. 다시 시도해주세요.',
  auth_failed: '카카오 인증에 실패했습니다. 다시 시도해주세요.',
  registration_failed: '서버 등록에 실패했습니다. 잠시 후 다시 시도해주세요.',
  server_error: '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
  state_mismatch: '로그인 요청을 확인하지 못했습니다. 다시 시도해주세요.',
  kakao_config: '카카오 로그인 설정이 올바르지 않습니다.',
}

// 주소의 값이라 무엇이든 올 수 있다 — `constructor` 같은 Object.prototype 이름이 객체로 잡히지 않게 own 속성만 본다
function errorMessageOf(code: string): string {
  return Object.hasOwn(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : '알 수 없는 오류가 발생했습니다.'
}

export function LoginPageContent({ approvalRequired }: { approvalRequired: boolean }) {
  const searchParams = useSearchParams()
  const urlError = searchParams.get('error')
  const next = safeRedirectPath(searchParams.get('next'))
  const [errorMessage, setErrorMessage] = useState<string | null>(
    urlError ? errorMessageOf(urlError) : null,
  )
  // 누른 버튼에만 진행 표시를 두려고 어느 경로로 나갔는지 기억한다
  const [pending, setPending] = useState<'default' | 'login' | null>(null)
  const isLoading = pending !== null

  // prompt=login: 브라우저에 남은 카카오 세션을 무시하고 로그인 화면을 띄워 다른 계정으로 들어갈 수 있게 한다
  // (카카오톡 인앱 브라우저는 미지원 — 그때는 기존 세션으로 진행된다)
  function handleKakaoLogin(prompt?: 'login') {
    if (isLoading) return
    setErrorMessage(null)
    setPending(prompt ?? 'default')
    // 카카오 authorize 주소는 서버(app/auth/login)가 만든다 — 일회용 state를 HttpOnly 쿠키에 넣어 콜백이 확인한다(로그인 CSRF 방지)
    const params = new URLSearchParams()
    if (next) params.set('next', next)
    if (prompt) params.set('prompt', prompt)
    const query = params.toString()
    window.location.href = `/auth/login${query ? `?${query}` : ''}`
  }

  return (
    <GlassCard texture>
      {/* Logo + Wordmark */}
      <div className="flex flex-col items-center gap-3 mb-10">
        <Image
          src="/logo.png"
          alt=""
          width={56}
          height={56}
          className="rounded-[12px] shadow-[0_4px_16px_rgba(143,68,48,.25)]"
          style={{ height: 56, width: 56 }}
        />
        <div className="text-center">
          <h1
            className="display text-5xl tracking-[-1px] select-none"
            style={{
              background: 'linear-gradient(135deg, var(--rose-700) 0%, var(--rose-500) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            KISTA
          </h1>
        </div>
        <p className="text-sm text-muted-foreground text-center">
          해외주식 분할매매를 증권사 API로 자동 실행합니다
        </p>
      </div>

      {approvalRequired && <ApprovalNotice />}

      {/* 에러 메시지 */}
      {errorMessage && (
        <p role="alert" className={cn('text-sm text-center mb-3', urlError === 'cancelled' ? 'text-muted-foreground' : 'text-status-error')}>
          {errorMessage}
        </p>
      )}

      {/* 카카오 로그인 — 카카오 로그인 디자인 가이드 색(#FEE500/#3C1E1E)을 따라야 해 공용 Button variant 대신 raw button.
          hover는 투명도 대신 명도(constraints 접근성 규칙, brand variant와 같은 brightness-95) */}
      <button
        type="button"
        onClick={() => handleKakaoLogin()}
        disabled={isLoading}
        className="flex items-center justify-center gap-2.5 w-full h-[52px] rounded-[10px] font-bold text-base transition-[filter] enabled:hover:brightness-95 select-none cursor-pointer border-0 bg-[#FEE500] text-[#3C1E1E] disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {pending === 'default' ? (
          <>
            <Spinner size={20} />
            카카오 연결 중…
          </>
        ) : (
          <>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#3C1E1E" aria-hidden="true">
              <path d="M12 3C6.5 3 2 6.4 2 10.6c0 2.7 1.9 5 4.7 6.4l-1 3.7c-.1.4.3.7.7.5l4.4-2.9c.4 0 .8.1 1.2.1 5.5 0 10-3.4 10-7.6C22 6.4 17.5 3 12 3z" />
            </svg>
            카카오로 시작하기
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => handleKakaoLogin('login')}
        disabled={isLoading}
        className={cn(buttonVariants({ variant: 'link' }), 'mt-2 h-11 w-full text-muted-foreground')}
      >
        {pending === 'login' ? '카카오 연결 중…' : '다른 카카오 계정으로 로그인'}
      </button>

      <div className="mt-2 text-center text-sm text-muted-foreground">
        가입 시 서비스 약관 및 개인정보 처리방침에 동의합니다.
      </div>

      {/* 비회원도 시장 패널은 볼 수 있다 — 로그인 화면이 막다른 길이 되지 않게 대시보드로 돌아가는 길을 둔다 */}
      <Link
        href="/dashboard"
        className="mt-4 block text-center text-sm font-semibold text-brand-fg-soft underline-offset-4 hover:underline"
      >
        로그인 없이 둘러보기
      </Link>
    </GlassCard>
  )
}
