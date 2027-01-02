// Google's sign-in window names the site that hosts the sign-in page. Serving that page
// from our own address lets the window say TradingFlow's address instead of Firebase's.
// This is Firebase's own recipe: firebase.google.com/docs/auth/web/redirect-best-practices
// It only ever talks to this one project.
const HOME = 'https://tradingflow-ad756.firebaseapp.com';

export async function onRequest({ request }) {
  const { pathname, search } = new URL(request.url);
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
  const headers = new Headers(request.headers); headers.delete('host'); headers.delete('cookie');
  return fetch(HOME + pathname + search, { method: request.method, headers, body: request.method === 'POST' ? request.body : undefined, redirect: 'manual' });
}
