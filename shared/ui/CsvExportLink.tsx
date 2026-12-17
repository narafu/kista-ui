'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { buttonVariants } from '@/components/ui/button-variants'
import { ApiError, apiMsg } from '@shared/api/errors'
import { fetchWithSession } from '@shared/lib/auth/browserSession'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'

/** 값이 없는 키는 뺀다 — 목록 조회에 넘긴 객체를 그대로 받아 같은 쿼리를 싣는다 */
export function csvExportHref(path: string, query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

const FAILED = '파일을 받지 못했습니다.'

// 서버가 만든 CSV(Content-Disposition: attachment)를 받는다. 링크를 그대로 따라가면 만료된 AT의 401·서버 거절이
// JSON 파일로 저장되므로, 클릭은 fetchWithSession(401 갱신·로그아웃)으로 받아 실패는 토스트로 알리고 성공만 파일로 저장한다.
// 금액은 원값이라 금액 감추기를 켠 사용자에게 한 줄 알린다
export function CsvExportLink({ href }: { href: string }) {
  const { hidden } = useAmountHiddenPreference()
  const [pending, setPending] = useState(false)

  async function download() {
    setPending(true)
    try {
      const res = await fetchWithSession(() => fetch(href))
      if (!res.ok) {
        toast.error(apiMsg(new ApiError(res.status, await res.json().catch(() => null)), FAILED))
        return
      }
      const name = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'export.csv'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      // 즉시 해제하면 일부 브라우저(Safari)가 저장을 시작하기 전에 URL이 사라진다
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      toast.error(FAILED)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <a
        href={href}
        download
        aria-disabled={pending}
        onClick={(e) => {
          e.preventDefault()
          if (!pending) void download()
        }}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        <Download aria-hidden />
        CSV 내보내기
      </a>
      {hidden === true && <p className="text-right text-xs text-muted-foreground">파일에는 금액이 가려지지 않고 담깁니다.</p>}
    </div>
  )
}
