'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@shared/api/client'
import { ApiError, apiFieldErrors, apiInlineMsg } from '@shared/api/errors'
import type { paths } from '@shared/lib/api-types'
import { useDebouncedValue } from '@shared/lib/hooks/use-debounced-value'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { DcaExecutionFilters, StrategyRequest, StrategyValidation, StrategyValidationTarget } from '../model/types'

// 검증 키 — ['post', 템플릿 경로, { params }, 바디 JSON 문자열]. 같은 입력이면 같은 키이고 placeholder가 [3]의 이전 바디를 읽는다.
// POST라 전역 무효화(GET 접두)·체결 무효화(TradeNotificationBridge)에 닿지 않는다
function validationKey(target: StrategyValidationTarget, body: string) {
  switch (target.kind) {
    case 'create': return ['post', '/api/accounts/{accountId}/trading-cycle-validations', { params: { path: { accountId: target.accountId } } }, body] as const
    case 'update': return ['post', '/api/trading-cycles/{id}/update-validations', { params: { path: { id: target.strategyId } } }, body] as const
    case 'vr-config': return ['post', '/api/trading-cycles/{id}/vr-config-validations', { params: { path: { id: target.strategyId } } }, body] as const
  }
}

type PostJsonBody<P extends keyof paths> = paths[P] extends { post: { requestBody?: { content: { 'application/json': infer B } } } } ? B : never

// 검증 바디는 각 제출 바디와 같다 — 폼이 만든 값을 그대로 보낸다. 호출하는 폼이 컴파일 때 이 타입에 맞춘다.
// 등록·수정은 제출과 같은 StrategyRequest다 — 유형·종목은 메타가 정해 string으로 넓혀 두었고, 보낼 때만 스펙 enum으로 본다
export interface StrategyValidationBodies {
  create: StrategyRequest
  update: StrategyRequest
  'vr-config': PostJsonBody<'/api/trading-cycles/{id}/vr-config-validations'>
}
type ValidationKind = StrategyValidationTarget['kind']
type ValidationRequest = {
  [K in ValidationKind]: { target: Extract<StrategyValidationTarget, { kind: K }>; body: StrategyValidationBodies[K] }
}[ValidationKind]

async function postValidation({ target, body }: ValidationRequest) {
  switch (target.kind) {
    case 'create':
      return (await api.POST('/api/accounts/{accountId}/trading-cycle-validations', { params: { path: { accountId: target.accountId } }, body: body as PostJsonBody<'/api/accounts/{accountId}/trading-cycle-validations'> })).data!
    case 'update':
      return (await api.POST('/api/trading-cycles/{id}/update-validations', { params: { path: { id: target.strategyId } }, body: body as PostJsonBody<'/api/trading-cycles/{id}/update-validations'> })).data!
    case 'vr-config':
      return (await api.POST('/api/trading-cycles/{id}/vr-config-validations', { params: { path: { id: target.strategyId } }, body })).data!
  }
}

// 저장 없는 검증 — 통과·거절 모두 200. 등록·VR 재설정 검증은 @Valid라 Bean Validation 위반만 400 ProblemDetail로 온다.
// 그 fieldErrors(api T7, 200과 같은 {field, detail}·같은 field 이름)를 그대로 쓰고, 없으면(DCA 규칙 누락 등) detail을 필드 없는 거절로 받는다
async function validateStrategy(request: ValidationRequest): Promise<StrategyValidation> {
  try {
    return await postValidation(request)
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 400) throw err
    const fieldErrors = apiFieldErrors(err)
    return { fieldErrors: fieldErrors.length > 0 ? fieldErrors : [{ field: null, detail: apiInlineMsg(err, '입력값을 확인해 주세요.') }], warnings: [], derived: null }
  }
}

export const STRATEGY_VALIDATION_DEBOUNCE_MS = 400

// 등록·수정·VR 재설정 입력을 디바운스해 서버 검증을 부른다. 키가 바디라 늦게 온 이전 입력의 응답은 최신 입력의 결과가 되지 못한다.
// current는 "지금 입력"의 결과만(디바운스 대기·placeholder·실패면 undefined) — 제출 차단은 이것만 본다.
// data는 표시용 — keepWhile(이전 바디, 지금 바디)이 참이면 새 응답 전까지 이전 결과를 유지해 깜빡임을 막는다.
// 벤더 일시 오류(429·503)만 1회 재시도한다. 404(사용자 복제본 없음)·네트워크 오류는 isError로 둔다.
// 같은 바디의 재조회가 실패해도 받아 둔 결과는 그 입력의 결과로 남는다(거절이 입력 변화 없이 풀리지 않게)
// enabled를 함수로 주면 디바운스된(실제로 보낼) 바디로 판정한다 — 지금 입력으로 판정하면 디바운스 대기 중에 이전 바디가 나간다
export function useStrategyValidationQuery<K extends ValidationKind, TBody extends StrategyValidationBodies[K] | null>(
  target: Extract<StrategyValidationTarget, { kind: K }>,
  body: TBody,
  // basis — 서버가 바디와 함께 보는 지금 설정. 바뀌면 같은 바디도 다시 검증한다
  options: { enabled: boolean | ((body: TBody) => boolean); keepWhile?: (prev: TBody, next: TBody) => boolean; basis?: string },
) {
  const json = JSON.stringify(body)
  const debounced = useDebouncedValue(json, STRATEGY_VALIDATION_DEBOUNCE_MS)
  const query = useQuery<StrategyValidation>({
    queryKey: [...validationKey(target, debounced), options.basis],
    // 키에 실린 JSON을 되읽은 바디 — 넣을 때 TBody로 맞췄다
    queryFn: () => validateStrategy({ target, body: JSON.parse(debounced) } as ValidationRequest),
    enabled: typeof options.enabled === 'function' ? options.enabled(JSON.parse(debounced)) : options.enabled,
    retry: (count, err) => count < 1 && err instanceof ApiError && (err.status === 429 || err.status === 503),
    placeholderData: (prev, prevQuery) => {
      const prevBody = prevQuery?.queryKey[3]
      return options.keepWhile && typeof prevBody === 'string' && options.keepWhile(JSON.parse(prevBody), JSON.parse(debounced))
        ? keepPreviousData(prev)
        : undefined
    },
  })
  const settled = debounced === json
  // 디바운스 대기 중에도 같은 범위(keepWhile)의 결과만 보인다 — 유형을 바꾼 직후 이전 유형의 최소 시드를 쓰지 않게
  const sameScope = settled || (options.keepWhile?.(JSON.parse(debounced), body) ?? false)
  return {
    data: sameScope ? query.data : undefined,
    current: settled && !query.isPlaceholderData ? query.data : undefined,
    isLoading: query.isLoading,
    isError: query.isError && settled,
    refetch: query.refetch,
  }
}

type DcaExecutionsQuery = NonNullable<paths['/api/trading-cycles/{id}/dca-executions']['get']['parameters']['query']>

// DCA 실행 이력(커서). 키는 $api 경로 키 모양이라 전략 종속 무효화·체결 무효화(/api/trading-cycles 아래)가 닿는다
export function useDcaExecutionsQuery(strategyId: string, params: DcaExecutionFilters & { size: number }, options?: { enabled?: boolean }) {
  const query = params as DcaExecutionsQuery
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/trading-cycles/{id}/dca-executions', { params: { path: { id: strategyId }, query } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/trading-cycles/{id}/dca-executions', { params: { path: { id: strategyId }, query: { ...query, cursor } } })).data!,
    enabled: options?.enabled !== false,
  })
}
