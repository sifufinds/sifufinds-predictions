// Grants an admin role to an existing (or new, pre-verified) account.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... [ADMIN_PASSWORD=...] deno run -A --node-modules-dir=none scripts/create-admin.ts <email> <role>
// ADMIN_PASSWORD is only needed to create a new account; it is read from the environment, never argv.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const [email, role = 'super_admin'] = Deno.args;
const password = Deno.env.get('ADMIN_PASSWORD');
const ROLES = ['super_admin', 'admin', 'editor', 'analyst'];
if (!email || !ROLES.includes(role)) {
  console.error(`usage: [ADMIN_PASSWORD=...] create-admin.ts <email> <${ROLES.join('|')}>`);
  Deno.exit(1);
}
const db = createClient(Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:54321', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const { data: existing } = await db.from('users').select('id').eq('email', email.toLowerCase()).maybeSingle();
let id = existing?.id as string | undefined;
if (!id) {
  if (!password) { console.error('No account with that email; set ADMIN_PASSWORD to create one.'); Deno.exit(1); }
  const { data, error } = await db.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { first_name: 'SifuFinds', last_name: 'Admin', date_of_birth: '1980-01-01', terms_accepted: true },
  });
  if (error) { console.error(error.message); Deno.exit(1); }
  id = data.user.id;
}
const { error } = await db.from('admin_users').upsert({ user_id: id, role });
if (error) { console.error(error.message); Deno.exit(1); }
console.log(`${email} is now ${role}`);
