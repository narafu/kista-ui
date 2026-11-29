import { FIREBASE_CONFIG } from '@shared/lib/env'

const FIREBASE_VERSION = '12.13.0'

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
