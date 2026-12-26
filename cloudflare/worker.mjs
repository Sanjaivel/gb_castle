export function publicConfig(env) {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
  const publishableKey = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) return null;
  return 'window.GB_SUPABASE_CONFIG = ' + JSON.stringify({ url, publishableKey }) + ';\n';
}

// Workers Static Assets serves matching website files before calling this fallback.
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== '/supabase-config.js') {
      return new Response('Not found', { status: 404 });
    }
    const script = publicConfig(env);
    return new Response(script ?? '// Missing or invalid public Supabase configuration.', {
      status: script ? 200 : 503,
      headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
};
