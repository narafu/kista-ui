import type { Instrumentation } from 'next'
// 서버 진입점이라 서버 전용 파일(api/server)을 쓴다 — 클라이언트 모듈을 끌어오지 않는다
import { reportServerError } from '@domains/admin/error-log/api/server'

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await reportServerError(error, request, context)
}
