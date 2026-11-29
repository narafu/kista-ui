import { ApiError, apiFieldErrors, apiMsg, fetchEither, jsonBody } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type { CursorPage } from '@shared/lib/query'
import type { Schema } from '@shared/lib/api-schema'
import type { CapitalInjectionRequest, CapitalWithdrawalRequest, DcaConfigRequest, DcaExecution, DcaExecutionFilters, ReconfigureVrRequest, Strategy, StrategyRequest, StrategyValidation, StrategyValidationTarget } from '../model/types'

export async function listAllStrategies(token?: string, includeArchived = false): Promise<Strategy[]> {
  const qs = buildQueryString({ includeArchived: includeArchived ? 'true' : undefined })
  return (await fetchEither<{ items: Strategy[] }>(`/api/trading-cycles${qs}`, undefined, token)).items
}

export async function listStrategies(accountId: string, token?: string): Promise<Strategy[]> {
  return (await fetchEither<{ items: Strategy[] }>(`/api/accounts/${accountId}/trading-cycles`, undefined, token)).items
}

// 단건 조회 엔드포인트가 없어 계좌 전략 목록에서 찾는다. 조회 실패는 던지고, 없으면 null.
export async function findStrategy(accountId: string, strategyId: string, token?: string): Promise<Strategy | null> {
  return (await listStrategies(accountId, token)).find((s) => s.id === strategyId) ?? null
}

export async function createStrategy(accountId: string, data: StrategyRequest, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/accounts/${accountId}/trading-cycles`, jsonBody('POST', data), token)
}

export async function updateStrategy(id: string, data: Partial<StrategyRequest>, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/trading-cycles/${id}`, jsonBody('PUT', data), token)
}

export async function reconfigureVr(id: string, data: ReconfigureVrRequest, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/trading-cycles/${id}/vr-config`, jsonBody('PUT', data), token)
}

export async function injectCapital(id: string, data: CapitalInjectionRequest, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/trading-cycles/${id}/capital-injection`, jsonBody('POST', data), token)
}

export async function withdrawCapital(id: string, data: CapitalWithdrawalRequest, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/trading-cycles/${id}/capital-withdrawal`, jsonBody('POST', data), token)
}

export async function reconfigureDca(id: string, data: DcaConfigRequest, token?: string): Promise<Strategy> {
  return fetchEither<Strategy>(`/api/trading-cycles/${id}/dca-config`, jsonBody('PUT', data), token)
}

export async function listDcaExecutions(id: string, params: DcaExecutionFilters & { cursor?: string; size?: number }, token?: string): Promise<CursorPage<DcaExecution>> {
  const qs = buildQueryString({ cursor: params.cursor, size: params.size, from: params.from, to: params.to, direction: params.direction, ruleKey: params.ruleKey })
  return fetchEither<CursorPage<DcaExecution>>(`/api/trading-cycles/${id}/dca-executions${qs}`, undefined, token)
}

export async function deleteStrategy(id: string, token?: string): Promise<void> {
  return fetchEither<void>(`/api/trading-cycles/${id}`, { method: 'DELETE' }, token)
}

export async function pauseStrategy(id: string, token?: string): Promise<void> {
  return fetchEither<void>(`/api/trading-cycles/${id}/pause`, { method: 'PATCH' }, token)
}

export async function archiveStrategy(id: string, token?: string): Promise<void> {
  return fetchEither<void>(`/api/trading-cycles/${id}/archive`, { method: 'PATCH' }, token)
}

export async function resumeStrategy(id: string, token?: string): Promise<void> {
  return fetchEither<void>(`/api/trading-cycles/${id}/resume`, { method: 'PATCH' }, token)
}

// DCA 등록의 가용 예수금(계좌 통화) — 규칙이 없으면 검증 POST가 400이라 규칙 없이 주는 시드 미리보기를 쓴다. 검증 derived.availableCash와 같은 계산
export async function getDcaAvailableCash(accountId: string, ticker: string): Promise<number | null> {
  const query = buildQueryString({ type: 'DCA', ticker })
  const raw = await fetchEither<Schema<'StrategySeedPreviewResponse'>>(`/api/accounts/${accountId}/strategy-seed-preview${query}`, { method: 'GET' })
  return raw.availableCash ?? null
}

function validationPath(target: StrategyValidationTarget): string {
  switch (target.kind) {
    case 'create': return `/api/accounts/${target.accountId}/trading-cycle-validations`
    case 'update': return `/api/trading-cycles/${target.strategyId}/update-validations`
    case 'vr-config': return `/api/trading-cycles/${target.strategyId}/vr-config-validations`
  }
}

// 저장 없는 검증 — 통과·거절 모두 200. 등록·VR 재설정 검증은 @Valid라 Bean Validation 위반만 400 ProblemDetail로 온다.
// 그 fieldErrors(api T7, 200과 같은 {field, detail}·같은 field 이름)를 그대로 쓰고, 없으면(DCA 규칙 누락 등) detail을 필드 없는 거절로 받는다
export async function validateStrategy(target: StrategyValidationTarget, body: unknown): Promise<StrategyValidation> {
  try {
    return await fetchEither<StrategyValidation>(validationPath(target), jsonBody('POST', body))
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 400) throw err
    const fieldErrors = apiFieldErrors(err)
    return { fieldErrors: fieldErrors.length > 0 ? fieldErrors : [{ field: null, detail: apiMsg(err, '입력값을 확인해 주세요.') }], warnings: [], derived: null }
  }
}
