'use client'

import { useState, useEffect, useRef } from 'react'
import { Pencil, Check, X } from 'lucide-react'
import { z } from 'zod'
import { $api } from '@shared/api/client'
import { Input } from '@/components/ui/input'
import { IconButton } from '@shared/ui/IconButton'
import { FormServerError } from '@shared/ui/form/FormServerError'
import { useAppForm } from '@shared/ui/form/useAppForm'

// 길이·문자 제한은 trim한 값 기준이다
const schema = z.object({
  nickname: z.string().trim().min(1, '닉네임을 입력하세요.').regex(/^[\p{L}\d ]{1,10}$/u, '한글·영문·숫자·공백 1~10자로 입력하세요.'),
})

interface Props {
  initialNickname: string
}

// 인라인 편집이라 보이는 라벨이 없어 FormField 대신 register로 입력을 잇는다
export function NicknameEditor({ initialNickname }: Props) {
  const [editing, setEditing] = useState(false)
  const mutation = $api.useMutation('patch', '/api/settings/nickname', { meta: { invalidates: ['/api/auth/me'] } })
  const form = useAppForm({
    schema,
    defaultValues: { nickname: initialNickname },
    mutation,
    toPayload: ({ nickname }) => ({ body: { nickname } }),
    successMessage: '닉네임을 변경했습니다',
    onDone: () => setEditing(false),
  })
  const error = form.formState.errors.nickname?.message

  const { setFocus } = form
  const editButtonRef = useRef<HTMLButtonElement>(null)
  // 편집이 끝나면 입력칸이 사라진다 — 포커스가 body로 빠지지 않게 수정 버튼으로 돌려보낸다(첫 렌더는 제외)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (editing) setFocus('nickname')
    else if (wasEditing.current) editButtonRef.current?.focus()
    wasEditing.current = editing
  }, [editing, setFocus])

  function startEdit() {
    form.reset({ nickname: initialNickname })
    setEditing(true)
  }

  function cancel() {
    setEditing(false)
    form.clearErrors()
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') cancel()
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="min-w-0 text-sm font-semibold">{initialNickname || '-'}</span>
        <IconButton ref={editButtonRef} onClick={startEdit} aria-label="닉네임 수정">
          <Pencil className="size-3.5" />
        </IconButton>
      </div>
    )
  }

  return (
    <form onSubmit={form.submit} className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <Input
          {...form.register('nickname')}
          type="text"
          onKeyDown={handleKeyDown}
          maxLength={10}
          placeholder="1~10자"
          aria-label="닉네임"
          aria-invalid={!!error}
          disabled={form.isPending}
          className="w-32"
        />
        <IconButton type="submit" disabled={form.isPending} aria-label="저장" className="text-status-ok hover:text-status-ok">
          <Check className="size-4" />
        </IconButton>
        <IconButton onClick={cancel} disabled={form.isPending} aria-label="취소">
          <X className="size-4" />
        </IconButton>
      </div>
      {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
      <FormServerError form={form} />
    </form>
  )
}
