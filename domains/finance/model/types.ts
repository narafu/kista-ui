export type { AssetClass, FinanceAccountType, FinanceCategoryType, Market } from '@shared/lib/api-schema'
import type { FinanceCategoryType, Schema } from '@shared/lib/api-schema'
import type { paths } from '@shared/lib/api-types'

// 수입·소비·저축 — 거래·예산이 쓰는 카테고리 타입(ASSET 제외). 스펙 enum의 부분집합
export type FlowType = Exclude<FinanceCategoryType, 'ASSET'>

export type AssetSnapshot = Schema<'AssetSnapshotResponse'>
export type AssetSnapshotRequest = Schema<'AssetSnapshotRequest'>
export type FinanceCategory = Schema<'FinanceCategoryResponse'>
export type FinanceAccount = Schema<'FinanceAccountResponse'>
export type MonthlyClosing = Schema<'MonthlyClosingResponse'>
export type FinanceCategoryRequest = Schema<'FinanceCategoryRequest'>
export type FinanceAccountRequest = Schema<'FinanceAccountRequest'>
export type FinanceGroup = Schema<'FinanceGroupResponse'>
export type FinanceGroupMember = Schema<'FinanceGroupMemberResponse'>
export type FinanceGroupInvitation = Schema<'FinanceGroupInvitationResponse'>
export type FinanceTransaction = Schema<'FinanceTransactionResponse'>
export type FinanceTransactionRequest = Schema<'FinanceTransactionRequest'>
export type FinanceBudget = Schema<'FinanceBudgetResponse'>
export type FinanceBudgetRequest = Schema<'FinanceBudgetRequest'>

// 서버 집계 응답의 하위 모양 — 생성 타입을 그대로 쓴다. 기준일은 서버 Clock(KST)이다.
export type AssetMonthlySummary = Schema<'MonthlySummary'>
export type AssetCompositionColumn = Schema<'AssetCompositionColumn'>
export type AssetCompositionBasis = paths['/api/finance/asset-snapshots/composition']['get']['parameters']['query']['basis']
export type BudgetProgressNode = Schema<'BudgetProgressNode'>

// 일괄 등록 미리보기 — 포함/제외(included)는 서버가 주지 않는 UI 상태라 여기 없다.
export type BulkRegisterItem = Schema<'Item'>

export type CategoryGroupNode = Schema<'Node'>

export type BulkRegisterPreview = Record<keyof Schema<'BulkRegisterPreviewResponse'>, CategoryGroupNode[]>

// 일괄 등록 실패 한 건 — kind(ASSET=요청 assets, TRANSACTION=transactions)·요청 배열 안 0부터 순번·사유 코드·문구
export type BulkFailedItem = Schema<'BulkFailedItem'>
