import type { Instrumentation } from 'next'
// 슬라이스 public API(index.ts) 예외: index는 'use client' 훅·리스너를 내보내 서버 진입점에 클라이언트 모듈을 끌어오지 않으려고 서버 전용 파일을 직접 쓴다
import { reportServerError } from '@domains/admin/error-log/api/server'

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await reportServerError(error, request, context)
}
