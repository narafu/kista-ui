import type { ClientErrorLogInput } from './types'

// 서로게이트 쌍 중간에서 잘리면 lone surrogate가 남아 서버 JSON 파싱·저장이 깨질 수 있어 끝의 high surrogate를 버린다
function truncate<T extends string | undefined>(value: T, max: number): T {
  return value?.slice(0, max).replace(/[\ud800-\udbff]$/, '') as T
}

// 수집 지점 셋(오류 경계·브라우저 전역·서버 instrumentation)이 함께 쓰는 요청 바디 변환.
// kista-api ClientErrorLogRequest @Size 한도(255/2000/8000) 초과 시 400으로 로그 자체가 유실되므로 잘라서 보낸다.
// context도 한도(20개, 키 100자, 값 500자)가 있어 하나만 넘어도 전체가 거절된다. digest는 서버 로그와 잇는 값이라 맨 앞에 둬 개수에서 밀리지 않게 한다.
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
  const { digest, ...rest } = context
  const entries = Object.entries({ digest: error?.digest ?? digest, ...rest })
    .filter((e): e is [string, string] => e[1] !== undefined)
    .slice(0, 20)
  return {
    errorType: truncate(error?.name || fallbackType, 255),
    message: truncate(error ? error.message : describe(thrown), 2000),
    stackTrace: truncate(error?.stack, 8000),
    context: Object.fromEntries(entries.map(([k, v]) => [truncate(k, 100), truncate(v, 500)])),
  }
}
