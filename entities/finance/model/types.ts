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
// 거래 목록은 커서 페이지형 — hasMore가 false면 nextCursor는 무시한다.
export type FinanceTransactionPage = Schema<'CursorPageFinanceTransactionResponse'>
export type FinanceTransactionRequest = Schema<'FinanceTransactionRequest'>
export type FinanceBudget = Schema<'FinanceBudgetResponse'>
export type FinanceBudgetRequest = Schema<'FinanceBudgetRequest'>

// kista-api FinanceBulkController — 순수 flat 배치 등록. 소스월→대상월 복제는 UI가 각 항목의
// entryDate/transactionDate를 대상월로 채워 보내는 방식으로 처리한다(서버는 관여하지 않음).
export type BulkFinanceRegisterRequest = Schema<'BulkFinanceRegisterRequest'>
export type BulkFinanceRegisterResponse = Schema<'BulkFinanceRegisterResponse'>

// ── 서버 집계 응답(kista-api /asset-snapshots/{summary,trend,composition,check}, /transactions/{summary,trend,
// budget-progress}, /bulk-register/preview) — 생성 타입을 그대로 쓴다. 기준일은 서버 Clock(KST)이다.
export type AssetSummary = Schema<'AssetSummaryResponse'>
export type AssetMonthlySummary = Schema<'MonthlySummary'>
export type AssetTrend = Schema<'AssetTrendResponse'>
export type AssetComposition = Schema<'AssetCompositionResponse'>
export type AssetCompositionColumn = Schema<'AssetCompositionColumn'>
export type AssetCompositionBasis = 'CATEGORY' | 'ASSET_CLASS'
export type AssetCheck = Schema<'AssetCheckResponse'>
export type FlowSummary = Schema<'FlowSummaryResponse'>
export type FlowTrend = Schema<'FlowTrendResponse'>
export type BudgetProgress = Schema<'BudgetProgressResponse'>
export type BudgetProgressNode = Schema<'BudgetProgressNode'>

// 일괄 등록 미리보기 — 포함/제외(included)는 서버가 주지 않는 UI 상태라 여기 없다.
export type BulkRegisterItem = Schema<'Item'>

export type CategoryGroupNode = Schema<'Node'>

export type BulkRegisterPreview = Record<keyof Schema<'BulkRegisterPreviewResponse'>, CategoryGroupNode[]>
