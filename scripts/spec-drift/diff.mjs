// ui의 openapi.json과 kista-api가 저장소에 고정해 둔 스펙 스냅샷(src/test/resources/openapi/spec-snapshot.json)을 비교한다.
// 설명·예시는 빼고 경로·메서드와 스키마 모양만 본다(예시의 15와 15.0 같은 차이는 세지 않는다).

// ui 스펙에만 있어도 되는 것 — ui는 로컬 api(local 프로파일)에서 스펙을 받아 개발용 경로가 함께 실린다
const UI_ONLY_OPERATIONS = [/^POST \/api\/auth\/dev-/, /^POST \/api\/admin\/scheduler\//]
const UI_ONLY_SCHEMAS = ['TokenResponse'] // 개발용 토큰 발급 응답

// 알고 있는 차이 — 항목마다 끝나는 조건(until)과 그 예정일(due, YYYY-MM-DD)을 적는다.
// 차이가 없어지면 지우라고, 예정일이 지났는데 남아 있으면 조건을 다시 보라고 실패로 알린다(조건 없이 영영 남는 항목을 막는다)
const MARKET_SESSIONS = { until: 'ui #56이 먼저 뺐다. api #23이 스펙에서 빼면 같아진다', due: '2027-01-16' }
export const KNOWN_DIFFERENCES = [
  { at: 'components.schemas.MetaBundle.properties.marketSessions', ...MARKET_SESSIONS },
  { at: 'components.schemas.MetaBundle.required', ...MARKET_SESSIONS },
]

const IGNORED_KEYS = new Set(['description', 'example', 'examples', 'title', 'summary', 'externalDocs'])

// 설명·예시를 빼고 순서를 맞춘다 — 스냅샷은 키를 정렬해 저장하고, required·enum·parameters의 순서는 뜻이 없다.
// properties 바로 아래의 키는 응답 필드 이름이라 summary·description이어도 지우지 않는다
function strip(value, fieldNames = false) {
  if (Array.isArray(value)) {
    const items = value.map((item) => strip(item))
    if (items.every((item) => item === null || typeof item !== 'object')) return [...items].sort()
    if (items.every((item) => item && typeof item.name === 'string' && typeof item.in === 'string')) {
      return [...items].sort((a, b) => `${a.in} ${a.name}`.localeCompare(`${b.in} ${b.name}`))
    }
    return items
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => fieldNames || !IGNORED_KEYS.has(key))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => [key, strip(v, !fieldNames && key === 'properties')]),
    )
  }
  return value
}

// 스키마 이름도 설명용 키와 겹칠 수 있어 스키마마다 따로 정리한다
const stripSchemas = (schemas = {}) => Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, strip(schema)]))

function operations(spec) {
  const result = new Map()
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const [method, op] of Object.entries(item)) {
      if (['get', 'post', 'put', 'patch', 'delete'].includes(method)) result.set(`${method.toUpperCase()} ${path}`, strip(op))
    }
  }
  return result
}

// 두 값이 다른 가장 깊은 위치들을 a.b.c 꼴로 돌려준다
function differences(a, b, at) {
  if (JSON.stringify(a) === JSON.stringify(b)) return []
  const objects = a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)
  if (!objects) return [at]
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].flatMap((key) => differences(a[key], b[key], `${at}.${key}`))
}

export function diffSpecs(ui, api, { today = new Date().toISOString().slice(0, 10), known = KNOWN_DIFFERENCES } = {}) {
  const problems = []
  const uiOps = operations(ui)
  const apiOps = operations(api)
  for (const key of uiOps.keys()) {
    if (!apiOps.has(key) && !UI_ONLY_OPERATIONS.some((re) => re.test(key))) problems.push(`api에 없는 경로: ${key}`)
  }
  for (const key of apiOps.keys()) if (!uiOps.has(key)) problems.push(`ui에 없는 경로: ${key}`)
  for (const [key, op] of uiOps) {
    if (apiOps.has(key)) problems.push(...differences(op, apiOps.get(key), key).map((at) => `경로 정의가 다름: ${at}`))
  }

  const uiSchemas = stripSchemas(ui.components?.schemas)
  const apiSchemas = stripSchemas(api.components?.schemas)
  for (const name of UI_ONLY_SCHEMAS) delete uiSchemas[name]
  const schemaDiffs = differences(uiSchemas, apiSchemas, 'components.schemas')
  const unexpected = schemaDiffs.filter((at) => !known.some((entry) => entry.at === at))
  problems.push(...unexpected.map((at) => `스키마가 다름: ${at}`))
  for (const entry of known) {
    if (!schemaDiffs.includes(entry.at)) {
      problems.push(`알고 있는 차이가 없어졌다 — KNOWN_DIFFERENCES에서 지운다: ${entry.at}`)
    } else if (entry.due < today) {
      problems.push(`알고 있는 차이의 예정일(${entry.due})이 지났다 — "${entry.until}"가 아직인지 보고 예정일을 고치거나 화면을 맞춘다: ${entry.at}`)
    }
  }
  return problems
}
