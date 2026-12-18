import { FIREBASE_CONFIG } from '@shared/lib/env'
import { version as FIREBASE_VERSION } from 'firebase/package.json'

// 서비스 워커의 compat 스크립트 버전은 설치된 firebase 패키지 버전을 따른다(빌드 때 번들에 들어간다) —
// 손으로 적어 두면 dependabot이 firebase를 올려도 포그라운드·백그라운드 SDK 버전이 어긋난다.
// firebase/app의 SDK_VERSION은 패키지 버전과 다를 수 있어(13.5.1 패키지가 13.5.0을 낸다) 쓰지 않는다

export async function GET() {

  const body = `
importScripts('https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-messaging-compat.js');
firebase.initializeApp(${JSON.stringify(FIREBASE_CONFIG)});
firebase.messaging();
`.trim();

  return new Response(body, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/',
    },
  });
}
