import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

function reply(status: number, code: string) {
  return Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store' } });
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return reply(405, 'post_required');
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, 'session_required');

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const { data: caller, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller.user) return reply(401, 'session_required');
    const { data: owner, error: lookupError } = await admin.from('owner_users')
      .select('can_manage_users').eq('user_id', caller.user.id).maybeSingle();
    if (lookupError) return reply(503, 'membership_unavailable');
    if (owner?.can_manage_users !== true) return reply(403, 'owner_required');

    const body = await request.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = body?.password;
    if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(username)) return reply(400, 'invalid_username');
    if (typeof password !== 'string' || password.trim().length < 10 || new TextEncoder().encode(password).length > 72) {
      return reply(400, 'invalid_password');
    }

    // Reserved, non-deliverable Auth identifier. Never attach access to an existing account.
    const { data, error } = await admin.auth.admin.createUser({
      email: username + '@staff.gbcastle.invalid', password, email_confirm: true
    });
    if (error || !data.user) {
      if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return reply(409, 'username_taken');
      if (error?.code === 'weak_password') return reply(400, 'invalid_password');
      return reply(502, 'creation_failed');
    }

    const { error: grantError } = await admin.from('owner_users').insert({
      user_id: data.user.id, can_manage_users: false
    });
    if (grantError) {
      // Only undo this request's newly created identity on a definite insert failure.
      if (/^[0-9A-Z]{5}$/.test(grantError.code)) await admin.auth.admin.deleteUser(data.user.id);
      return reply(503, 'membership_unavailable');
    }
    return reply(201, 'created');
  } catch {
    return reply(500, 'creation_failed');
  }
});
