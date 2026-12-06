import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { addGMaxBelowInitialIssue } from './vrRampSchema'

function issuesOf(eff: Parameters<typeof addGMaxBelowInitialIssue>[1]) {
  const r = z.object({}).superRefine((_v, ctx) => addGMaxBelowInitialIssue(ctx, eff)).safeParse({})
  return r.success ? [] : r.error.issues
}

describe('addGMaxBelowInitialIssue', () => {
  it('gMax < initialGradient면 gMax 이슈 1건', () => {
    const issues = issuesOf({ initialGradient: 10, gStepWeeks: 1, gMax: 5 })
    expect(issues).toHaveLength(1)
    expect(issues[0].path).toEqual(['gMax'])
  })
  it('gStepWeeks가 0이면 이슈 없음', () => {
    expect(issuesOf({ initialGradient: 10, gStepWeeks: 0, gMax: 5 })).toHaveLength(0)
  })
  it('initialGradient가 null이면 이슈 없음', () => {
    expect(issuesOf({ initialGradient: null, gStepWeeks: 1, gMax: 5 })).toHaveLength(0)
  })
})
