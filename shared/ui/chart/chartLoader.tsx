import type { ComponentType } from 'react'
import { reportClientError } from '@shared/lib/error-report/client'
import { toClientErrorInput } from '@shared/lib/error-report/toClientErrorInput'

function ChartUnavailable() {
  return <p role="alert" className="py-10 text-center text-sm text-muted-foreground">차트를 불러오지 못했습니다. 화면을 새로고침해주세요.</p>
}

/**
 * `dynamic()`에 넘기는 차트 로더. `dynamic()`은 코드를 못 받으면(배포로 옛 파일이 사라짐·연결 끊김) 화면 전체를
 * 오류로 바꾸고 그 실패를 새로고침 전까지 기억한다 — 차트 자리에만 알리고 새로고침을 권한다(보던 화면·입력을
 * 지키려고 자동 새로고침은 하지 않는다). 오류 경계를 거치지 않으므로 오류 로그는 여기서 보낸다.
 */
export const chartLoader = <P,>(load: () => Promise<ComponentType<P>>) => (): Promise<ComponentType<P>> =>
  load().catch((error: unknown) => {
    void reportClientError(toClientErrorInput(error, { pathname: window.location.pathname, source: 'chart' }))
    return ChartUnavailable
  })
