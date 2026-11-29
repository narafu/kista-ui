import type { ClientErrorLogInput } from './types'

// 서로게이트 쌍 중간에서 잘리면 lone surrogate가 남아 서버 JSON 파싱·저장이 깨질 수 있어 끝의 high surrogate를 버린다
function truncate<T extends string | undefined>(value: T, max: number): T {
  return value?.slice(0, max).replace(/[\ud800-\udbff]$/, '') as T
}

// 수집 지점 셋(오류 경계·브라우저 전역·서버 instrumentation)이 함께 쓰는 요청 바디 변환.
// kista-api ClientErrorLogRequest @Size 한도(255/2000/8000) 초과 시 400으로 로그 자체가 유실되므로 잘라서 보낸다.
// context는 서버 한도가 없지만 비정상적으로 긴 값이 쌓이지 않도록 값마다 500자로 제한한다.
// throw된 값이 Error가 아니면(Promise.reject('x') 등) 이름은 fallbackType, 메시지는 String(value)로 둔다(errorType은 @NotBlank).
// String()은 프로토타입 없는 객체(Object.create(null))에서 throw한다 — 리스너 안에서 2차 오류가 나지 않게 막는다
function describe(value: unknown): string {
  try {
    return String(value)
  } catch {
    return Object.prototype.toString.call(value)
  }
}

export function toClientErrorInput(
  thrown: unknown,
  context: Record<string, string | undefined>,
  fallbackType = 'Error',
): ClientErrorLogInput {
  const error = thrown instanceof Error ? (thrown as Error & { digest?: string }) : undefined
  const entries = Object.entries({ ...context, digest: error?.digest ?? context.digest })
    .filter((e): e is [string, string] => e[1] !== undefined)
  return {
    errorType: truncate(error?.name || fallbackType, 255),
    message: truncate(error ? error.message : describe(thrown), 2000),
    stackTrace: truncate(error?.stack, 8000),
    context: Object.fromEntries(entries.map(([k, v]) => [k, truncate(v, 500)])),
  }
}
