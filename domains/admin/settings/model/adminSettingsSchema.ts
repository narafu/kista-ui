import { z } from 'zod'
import type { RuntimeConfig } from './runtimeSettings'
import { validateAdminSettings } from './validateAdminSettings'

// 운영 설정 폼의 검증 스키마

// z.object는 모르는 키를 지워 요청 바디가 바뀐다 — 값을 그대로 통과시키고 기존 규칙(validateAdminSettings)을 필드 경로에 붙인다
const errorPath = (key: string) => {
  const [head, name] = key.split('.')
  return head === 'benchmarks' ? ['benchmarks', name] : ['strategies', head, 'fields', name]
}
export const createAdminSettingsSchema = (holdLabel: string) => z.custom<RuntimeConfig>().superRefine((settings, ctx) => {
  for (const [key, message] of Object.entries(validateAdminSettings(settings, holdLabel))) {
    ctx.addIssue({ code: 'custom', path: errorPath(key), message })
  }
})
