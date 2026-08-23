// Edge Function: create-member
// Admin-only: creates the auth user (IC → synthetic email, default password)
// and the profile row in one call. Deploy: `supabase functions deploy create-member`
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ALLOWED_FIELDS = [
  'member_id', 'family_id', 'name_en', 'name_zh', 'dob', 'relationship',
  'occupation', 'marriage', 'phone', 'phone_country', 'remark',
  'shirt_size', 'school', 'grade', 'year_joined',
] as const;

Deno.serve(async (req) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Verify the caller is a signed-in admin
    const jwt = req.headers.get('authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await supabaseAdmin.auth.getUser(jwt);
    if (!caller.user) return json({ error: 'unauthorized' }, 401, cors);

    const { data: callerProfile } = await supabaseAdmin
      .from('profiles').select('rights').eq('id', caller.user.id).single();
    if (!callerProfile || (callerProfile.rights & 8) === 0) {
      return json({ error: 'admin only' }, 403, cors);
    }

    const body = await req.json();
    const ic: string = String(body.ic ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    if (ic.length < 6) return json({ error: 'invalid ic' }, 400, cors);

    const { data: settings } = await supabaseAdmin
      .from('app_settings').select('value').eq('key', 'default_password').single();
    const defaultPassword = (settings?.value as string) ?? '0000';
    // Supabase requires >= 6 chars; pad the legacy "0000" style
    const password = defaultPassword.length >= 6 ? defaultPassword : ic.slice(-2) + defaultPassword;

    const { data: created, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: `${ic}@dzg.internal`,
      password,
      email_confirm: true,
    });
    if (authErr) return json({ error: authErr.message }, 400, cors);

    const profile: Record<string, unknown> = {
      id: created.user.id,
      ic,
      status: 'approved',
      must_change_password: true,
    };
    for (const f of ALLOWED_FIELDS) if (body[f] !== undefined) profile[f] = body[f];

    const { error: profErr } = await supabaseAdmin.from('profiles').insert(profile);
    if (profErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id); // rollback
      return json({ error: profErr.message }, 400, cors);
    }

    return json({ id: created.user.id, ic, password }, 200, cors);
  } catch (e) {
    return json({ error: String(e) }, 500, cors);
  }
});

function json(data: unknown, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
