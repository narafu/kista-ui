// 로컬 kista-api(KISTA_ROLE=all, :8080) OpenAPI 스펙을 openapi.json으로 저장한다.
// role=web만 띄우면 엔진 경로가 스펙에서 빠지므로 all로 띄운 프로세스 기준이다.
import { writeFileSync } from 'node:fs'

const url = 'http://localhost:8080/api-docs'
const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
if (!res.ok) throw new Error(`${url} ${res.status}`)
// 여러 줄로 저장한다 — 한 줄이면 스펙을 고친 브랜치끼리 합칠 때마다 파일 전체가 충돌한다
writeFileSync('openapi.json', `${JSON.stringify(await res.json(), null, 2)}\n`)
