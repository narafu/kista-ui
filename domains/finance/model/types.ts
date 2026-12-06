export type { AssetClass, FinanceAccountType, FinanceCategoryType, Market } from '@shared/lib/api-schema'
import type { Schema } from '@shared/lib/api-schema'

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
export type AssetCompositionBasis = 'CATEGORY' | 'ASSET_CLASS'
export type BudgetProgressNode = Schema<'BudgetProgressNode'>

// 일괄 등록 미리보기 — 포함/제외(included)는 서버가 주지 않는 UI 상태라 여기 없다.
export type BulkRegisterItem = Schema<'Item'>

export type CategoryGroupNode = Schema<'Node'>

export type BulkRegisterPreview = Record<keyof Schema<'BulkRegisterPreviewResponse'>, CategoryGroupNode[]>
