// 도메인 Route Handler(auth/{logout,me,refresh}·trades/stream·health)보다 덜 구체적이라 그 밖의 /api/** 요청만 받는다
export { apiProxy as GET, apiProxy as POST, apiProxy as PUT, apiProxy as PATCH, apiProxy as DELETE } from '@shared/lib/proxy/apiProxy'
