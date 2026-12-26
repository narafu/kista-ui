'use client'

import { z } from 'zod'
import { useAppForm, type AppForm, type MutationLike } from '@shared/ui/form/useAppForm'

const schema = z.object({
  botToken: z.string().trim().min(1, 'Bot Token을 입력하세요'),
  chatId: z.string().trim().min(1, 'Chat ID를 입력하세요'),
})

type TelegramCredentials = z.infer<typeof schema>
export type TelegramForm = AppForm<TelegramCredentials>

/** 텔레그램 Bot Token/Chat ID 입력·검증·제출. 어느 봇(개인·관리자)인지는 mutation이 정한다 */
export function useTelegramForm({ mutation, onDone }: {
  mutation: MutationLike<{ body: TelegramCredentials }>
  onDone?: () => void
}): TelegramForm {
  // 실패 토스트는 전역 MutationCache가 띄운다 — 여기서 또 띄우면 중복된다
  const form: TelegramForm = useAppForm({
    schema,
    defaultValues: { botToken: '', chatId: '' },
    mutation,
    toPayload: (body) => ({ body }),
    successMessage: '텔레그램을 연결했습니다',
    onDone: () => {
      form.reset()
      onDone?.()
    },
  })
  return form
}
