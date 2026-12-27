'use client'

import { useEffect, useMemo } from 'react'
import { Input } from '@/components/ui/input'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import { KrwAmountField } from '@domains/finance/ui/KrwAmountField'
import { Surface } from '@shared/ui/Surface'
import { todayKst } from '@shared/lib/format'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isInvestmentCategoryId } from '@domains/finance/lib/aggregate'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { useCategoryPathState } from '@domains/finance/hooks/useCategoryPathState'
import { GroupLedgerCategoryNotice } from '@domains/finance/ui/GroupLedgerCategoryNotice'
import type { AssetSnapshot, AssetSnapshotRequest, FinanceAccount, MonthlyClosing } from '@domains/finance/model/types'
import { DEFAULT_STRATEGY_SUGGESTIONS } from '@domains/user/model/types'
import { AccountField, ComboField, MarketAssetClassFields } from './AssetFormFields'
import { FIXED_ASSET_META, MODE_LABEL, MODE_PENDING_LABEL, NO_ACCOUNT_VALUE, assetFormSchema, buildAssetPayload, categoryChangeEffect, initialFormValues, isEntryLocked, keptAccountOption } from './model/assetFormHelpers'
import type { AssetFormMode } from './model/assetFormHelpers'
import { FINANCE_DATE_MAX, FINANCE_DATE_MIN, FINANCE_MEMO_MAX_LENGTH } from '@domains/finance/model/inputLimits'

export type { AssetFormMode }

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_ACCOUNTS: FinanceAccount[] = []
const EMPTY_CLOSINGS: MonthlyClosing[] = []

interface Props {
  mode: AssetFormMode
  initial?: AssetSnapshot
  onSuccess: () => void
  onCancel: () => void
}

export function AssetForm({ mode, initial, onSuccess, onCancel }: Props) {
  const { meta } = useMeta()
  const accountsQuery = $api.useQuery('get', '/api/finance/accounts')
  const accounts = accountsQuery.data?.items ?? EMPTY_ACCOUNTS
  // 목록을 못 받으면 Select가 빈 채로 남아 저장이 왜 막혔는지 알 수 없다 — 이유를 필드 아래에 알린다.
  const accountsFailed = accountsQuery.isError && !accountsQuery.data
  // 계좌 Select 정렬: accountType별로 묶고(순서는 meta.financeAccountTypes 기준) 그룹 내에서는 이름 가나다순.
  const accountsByType = useMemo(() => {
    const groups: { type: string; label: string; accounts: FinanceAccount[] }[] = []
    for (const typeMeta of meta.financeAccountTypes) {
      const inType = accounts.filter((a) => a.accountType === typeMeta.code).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      if (inType.length > 0) groups.push({ type: typeMeta.code, label: typeMeta.label, accounts: inType })
    }
    return groups
  }, [accounts, meta.financeAccountTypes])
  // 운용전략 추천 목록은 유저별 설정(user_settings.strategy_suggestions)이 SSOT다 — strategy는
  // 여전히 자유 입력이라 유저 정보 로딩 전에는 알려진 기본값으로 폴백한다.
  const strategySuggestions = $api.useQuery('get', '/api/auth/me').data?.strategySuggestions ?? DEFAULT_STRATEGY_SUGGESTIONS

  const createMutation = $api.useMutation('post', '/api/finance/asset-snapshots')
  const updateMutation = $api.useMutation('put', '/api/finance/asset-snapshots/{id}')
  // 그룹 소속일 때만 스위치를 노출한다 — edit 모드는 groupId가 이미 고정돼 있어 대상 아님.
  const canShareToGroup = useCanShareToGroup()
  const mutation = eitherMutation(
    mode === 'edit',
    createMutation, ({ body, shareToGroup }: { body: AssetSnapshotRequest; shareToGroup: boolean }) => ({ body, params: { query: shareToGroup ? { shareToGroup: true } : undefined } }),
    updateMutation, ({ body }) => ({ body, params: { path: { id: initial?.id ?? '' } } }),
  )
  const form = useAppForm({
    schema: assetFormSchema,
    defaultValues: initialFormValues(initial, todayKst(), mode),
    // 성공 뒤 목록으로 넘어가는 동안에도 잠근다 — 다시 누르면 한 번 더 저장한다
    mutation: { ...mutation, isPending: mutation.isPending || createMutation.isSuccess || updateMutation.isSuccess },
    toPayload: ({ shareToGroup, ...values }) => ({ body: buildAssetPayload(values), shareToGroup: canShareToGroup && shareToGroup }),
    successMessage: mode === 'edit' ? '자산 기록을 수정했습니다' : mode === 'duplicate' ? '자산 기록을 복제했습니다' : '자산 기록을 등록했습니다',
    onDone: onSuccess,
  })
  const [entryDate, categoryId, shareToGroup] = form.watch(['entryDate', 'categoryId', 'shareToGroup'])
  const monthlyClosings = $api.useQuery('get', '/api/finance/monthly-closings').data?.items ?? EMPTY_CLOSINGS
  const monthClosed = isEntryLocked(monthlyClosings, entryDate, mode, initial)
  // 경로로 풀리지 않는 categoryId(복제 원본의 삭제된 카테고리·그룹 기록에서 빠진 개인 카테고리·목록 로드 실패)는 제출을 잠근다 — 경로 기준으로 판정.
  // 카테고리를 아직 고르지 않은 경우(categoryId '')는 잠금이 아니라 zod의 필드 오류다
  const { selectedPath, setSelectedPath, cascadeLevels, categoryId: pathCategoryId, excluded, categoriesQuery } = useCategoryPathState({
    type: 'ASSET',
    groupLedger: mode === 'edit' ? !!initial?.groupId : canShareToGroup && shareToGroup,
    seedCategoryId: initial?.categoryId,
    keptCategoryId: mode === 'edit' ? initial?.categoryId : undefined,
    keptCategoryName: initial?.categoryName,
  })
  const categoriesFailed = categoriesQuery.isError && !categoriesQuery.data

  // 계좌 — 내 목록(내 개인 ∪ 현재 그룹 계좌)은 개인·그룹 기록 어느 쪽에 연결해도 된다(그룹 기록은 그 그룹 계좌·본인 개인 계좌, 서버 L5).
  // 수정은 기록이 이미 가리키는 목록 밖 계좌(다른 그룹원의 개인 계좌·삭제된 계좌)를 선택지에 남긴다(그대로 두면 서버가 다시 검사하지 않는다).
  // 복제는 새 참조라 그런 계좌를 쓸 수 없어(서버 403·404) 목록을 받은 뒤 비우고 알린다
  const keptAccount = mode === 'edit' && initial && accountsQuery.isSuccess ? keptAccountOption(initial, accounts) : undefined
  const sourceAccountUnavailable = mode === 'duplicate' && !!initial && accountsQuery.isSuccess && !!keptAccountOption(initial, accounts)
  const { getValues, setValue } = form
  useEffect(() => {
    if (sourceAccountUnavailable && getValues('accountId') === initial?.accountId) setValue('accountId', NO_ACCOUNT_VALUE)
  }, [sourceAccountUnavailable, initial, getValues, setValue])
  // 운용전략 필드는 L1 카테고리가 '투자'(고정 시스템 카테고리)일 때만 노출한다.
  const showStrategy = isInvestmentCategoryId(selectedPath[0])
  const fixedAssetMeta = FIXED_ASSET_META[selectedPath[0] ?? '']
  const isPending = form.isPending

  const categoryUnresolved = categoryId !== '' && pathCategoryId === ''
  // 목록 로딩 중에도 잠근다(전환 전과 같은 수준) — 문구는 로드가 끝나 정말 못 풀 때만 띄운다. 로드 실패는 아래 "불러오지 못했습니다" 문구가 이유다
  const locked = monthClosed || categoryUnresolved

  return (
    <form onSubmit={(e) => (locked ? e.preventDefault() : form.submit(e))}>
      <div className="max-w-xl">
        <Surface className="space-y-4">
          <FormField control={form.control} name="entryDate" label="기준일" required>
            {(f) => <Input {...f} type="date" min={FINANCE_DATE_MIN} max={FINANCE_DATE_MAX} disabled={isPending} />}
          </FormField>

          <FormField control={form.control} name="categoryId" label="카테고리" required id="category">
            {(f) => (
              <CascadingCategorySelect
                levels={cascadeLevels}
                path={selectedPath}
                onPathChange={(next) => {
                  const effect = categoryChangeEffect(selectedPath[0], next)
                  if (effect.clearStrategy) form.setValue('strategy', '')
                  if (effect.fixed) {
                    form.setValue('assetClass', effect.fixed.assetClass)
                    form.setValue('market', effect.fixed.market)
                  }
                  setSelectedPath(next)
                  f.onChange(next.at(-1) ?? '')
                }}
                allowClear={false}
                id={f.id}
                triggerRef={f.ref}
                aria-invalid={f['aria-invalid']}
                aria-describedby={f['aria-describedby']}
                aria-required={f['aria-required']}
                className="w-full"
                disabled={isPending}
              />
            )}
          </FormField>
          {excluded ? <GroupLedgerCategoryNotice /> : categoryUnresolved && categoriesQuery.isSuccess && (
            <p className="text-xs text-status-error">선택한 카테고리를 찾을 수 없습니다. 카테고리를 다시 선택하세요.</p>
          )}
          {categoriesFailed && (
            <p className="text-xs text-status-error">카테고리 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</p>
          )}

          {!fixedAssetMeta && <MarketAssetClassFields control={form.control} meta={meta} disabled={isPending} />}

          <AccountField control={form.control} accounts={accounts} accountsByType={accountsByType} keptAccount={keptAccount} disabled={isPending} loadFailed={accountsFailed} />
          {sourceAccountUnavailable && (
            <p className="text-xs text-muted-foreground">원본 계좌({initial?.accountName ?? '목록에 없는 계좌'})는 새 기록에 연결할 수 없어 비웠습니다.</p>
          )}

          <FormField control={form.control} name="memo" label="메모">
            {(f) => <Input {...f} placeholder="자유롭게 메모를 남겨보세요" disabled={isPending} maxLength={FINANCE_MEMO_MAX_LENGTH} />}
          </FormField>

          {showStrategy && <ComboField control={form.control} placeholder="예: VR, 자유 메모" suggestions={strategySuggestions} disabled={isPending} />}

          <FormField control={form.control} name="amountDigits" label="금액" required id="amount">
            {(f) => (
              <KrwAmountField {...f} onValueChange={f.onChange} unitId="amountUnit" disabled={isPending} placeholder="0" />
            )}
          </FormField>

          {mode !== 'edit' && canShareToGroup && (
            <ShareToGroupSwitch id="assetShareToGroup" checked={shareToGroup} onCheckedChange={(checked) => form.setValue('shareToGroup', checked)} disabled={isPending} />
          )}

          {/* 저장이 막힌 이유를 버튼 바로 위에서 알린다 */}
          {monthClosed && <MonthClosedNotice />}

          <FormActions sticky="card" onCancel={onCancel} form={form} locked={locked} label={MODE_LABEL[mode]} pendingLabel={MODE_PENDING_LABEL[mode]} className="pt-2" />
        </Surface>
      </div>
    </form>
  )
}
