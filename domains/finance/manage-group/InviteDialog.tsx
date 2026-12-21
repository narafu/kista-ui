'use client'

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Copy, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { buttonVariants } from '@/components/ui/button-variants'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { cn } from '@shared/lib/utils'
import type { FinanceGroupInvitation } from '@domains/finance/model/types'

// 초대 발급 API는 상한을 두지 않지만(kista-api), 재조회 API가 없어 발급 즉시 코드를 잃어버리면
// 복구 불가능하다 — 프리셋으로 제한해 실수로 과도한 만료시간을 입력하는 걸 막는다.
const EXPIRES_PRESETS = [
  { value: '24', label: '1일(24시간)' },
  { value: '72', label: '3일(72시간)' },
  { value: '168', label: '7일(168시간)' },
]

interface Props {
  // 이미 그룹이 있으면 그 그룹 ID. 무그룹(개인) 유저는 이 값을 서버가 무시한다 — kista-api가
  // 무그룹 유저의 초대 발급 시점에 새 그룹을 만들고 본인을 OWNER로 등록하므로, 호출부(GroupManager)가
  // 이 경우 본인 userId를 그대로 넘긴다(경로 세그먼트만 채우는 용도, 실제로 쓰이지 않음).
  groupId: string
}

export function InviteDialog({ groupId }: Props) {
  const [open, setOpen] = useState(false)
  const [expiresInHours, setExpiresInHours] = useState('24')
  const [invitation, setInvitation] = useState<FinanceGroupInvitation | null>(null)
  const [copied, setCopied] = useState(false)
  // 무그룹 사용자의 첫 발급은 서버가 그룹을 만든다. 성공 즉시 전역 무효화로 그룹 목록이 바뀌면 GroupManager가
  // "그룹 있음" 화면으로 바뀌며 이 다이얼로그(무그룹 쪽 인스턴스)가 언마운트돼, 다시 볼 수 없는 코드가 사라진다.
  // 그래서 자동 무효화를 끄고 다이얼로그를 닫을 때(또는 닫지 않고 화면을 떠날 때) /api/finance를 다시 받는다.
  const queryClient = useQueryClient()
  const mutation = $api.useMutation('post', '/api/finance/groups/{id}/invitations', { meta: { invalidate: false } })
  const issuedRef = useRef(false)

  useEffect(() => () => {
    if (issuedRef.current) void invalidateApiPaths(queryClient, ['/api/finance'])
  }, [queryClient])

  // 복사 완료 표시를 잠깐 보여준 뒤 원래 라벨/아이콘으로 되돌린다.
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) {
      if (issuedRef.current) {
        issuedRef.current = false
        void invalidateApiPaths(queryClient, ['/api/finance'])
      }
      setInvitation(null)
      setExpiresInHours('24')
      setCopied(false)
    }
  }

  async function handleCopy() {
    if (!invitation) return
    try {
      await navigator.clipboard.writeText(invitation.code)
      setCopied(true)
      toast.success('초대 코드를 복사했습니다')
    } catch {
      // 이 코드는 재조회가 안 되므로 실패 시 사용자가 직접 선택해 복사할 수 있도록 알린다.
      toast.error('복사에 실패했습니다. 코드를 직접 선택해 복사해주세요.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger className={cn(buttonVariants({ variant: 'brand-soft', size: 'sm' }), 'gap-1.5')}>
        <Plus className="size-3.5" />
        초대 코드 발급
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>초대 코드 발급</DialogTitle>
          <DialogDescription>발급된 코드를 전달받은 사람이 입력하면 이 그룹에 참여합니다.</DialogDescription>
        </DialogHeader>

        {invitation ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-muted p-4 text-center">
              <p className="text-2xl font-mono font-semibold tracking-widest">{invitation.code}</p>
            </div>
            <p className="text-sm text-destructive">이 코드는 다시 확인할 수 없으니 지금 복사하거나 전달하세요.</p>
            <Button type="button" className="w-full gap-2" onClick={handleCopy}>
              {copied ? (<><Check className="size-4" />복사됨</>) : (<><Copy className="size-4" />코드 복사</>)}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Select
              items={EXPIRES_PRESETS}
              value={expiresInHours}
              onValueChange={(next) => { if (next) setExpiresInHours(next) }}
            >
              <SelectTrigger aria-label="만료 시간" className="w-full h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPIRES_PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button
              type="button"
              className="w-full"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ params: { path: { id: groupId } }, body: { expiresInHours: Number(expiresInHours) } }, {
                onSuccess: (issued) => {
                  issuedRef.current = true
                  setInvitation(issued)
                },
              })}
            >
              {mutation.isPending ? '발급 중…' : '발급하기'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
