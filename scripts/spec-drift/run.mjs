// 매주 CI(.github/workflows/spec-drift.yml)가 돈다. 로컬: npm run spec:drift
// 차이가 나면 api가 먼저 바뀐 것이다 — 로컬 api로 npm run fetch:spec && npm run gen:types를 돌리고 화면을 맞추거나, 의도한 차이면 diff.mjs의 목록에 끝나는 조건(until)과 예정일(due)을 함께 적는다
import { readFileSync } from 'node:fs'
import { diffSpecs } from './diff.mjs'

const url = process.env.API_SPEC_SNAPSHOT_URL || 'https://raw.githubusercontent.com/narafu/kista-api/main/src/test/resources/openapi/spec-snapshot.json'
const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
if (!res.ok) throw new Error(`${url} ${res.status}`)
const problems = diffSpecs(JSON.parse(readFileSync('openapi.json', 'utf8')), await res.json())

if (problems.length === 0) {
  console.log('openapi.json이 kista-api main의 스펙 스냅샷과 같다')
} else {
  console.error(`openapi.json과 kista-api main의 스펙 스냅샷이 ${problems.length}곳 다르다`)
  for (const problem of problems) console.error(`- ${problem}`)
  process.exit(1)
}
