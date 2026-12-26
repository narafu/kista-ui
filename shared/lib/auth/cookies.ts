export const KISTA_TOKEN_COOKIE = 'kista-token'
export const RT_COOKIE = 'refresh_token'

// 쿠키에서 읽은 AT(JWT)·RT(패딩 없는 base64url)를 api 요청 헤더에 담아도 되는지 본다. 쿠키 값은 브라우저에서 바뀔 수 있고,
// 헤더에 담지 못하는 문자가 섞이면 fetch가 요청을 보내지 않고 실패해 함께 보내려던 다른 값까지 전달되지 않는다
export function isSendableToken(value: string | undefined): value is string {
  return !!value && /^[\w.-]+$/.test(value)
}
