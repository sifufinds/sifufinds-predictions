'use server';
import { WRITE_ROLES, check, num, run, str } from '@/lib/admin';

export async function addConversion(form: FormData) {
  await run('/affiliates', WRITE_ROLES, async ({ supabase }) => {
    check(await supabase.from('affiliate_conversions').insert({
      bookmaker_id: str(form, 'bookmaker_id')!, event: str(form, 'event')!, amount: num(form, 'amount'), currency: str(form, 'currency')?.toUpperCase() ?? null,
      external_ref: str(form, 'external_ref'), click_id: str(form, 'click_id'), occurred_at: str(form, 'occurred_at') ? new Date(str(form, 'occurred_at')!).toISOString() : null, source: 'admin_entry',
    }));
    return 'Conversion recorded';
  });
}
