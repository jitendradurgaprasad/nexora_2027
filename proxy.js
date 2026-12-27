import { next } from '@vercel/functions';

export default function proxy(request) {
  const host = (request.headers.get('host') || '').toLowerCase().split(':')[0];
  if (host !== 'nexora-2k27.vercel.app') {
    return new Response('404 Not Found — This site is only accessible at https://nexora-2k27.vercel.app', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return next();
}
