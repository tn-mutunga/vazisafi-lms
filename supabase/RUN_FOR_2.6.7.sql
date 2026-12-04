-- RUN_FOR_2.6.7.sql · everything the cloud needs since v2.6.5, in one paste. Safe to re-run.
-- Contains 16_payment_audit_sync.sql + 17_handover.sql + 18_karibu15_check.sql.

-- 16_payment_audit_sync.sql — run once in Supabase → SQL Editor. Safe to re-run.
-- Statement checks (the +/− difference next to a verified payment) now reach every laptop.
-- A laptop that has not seen the check can never wipe it: once a payment has a statement
-- amount or is verified, an upload without those keeps what the cloud already has.

alter table payments add column if not exists stmt_amount bigint;
alter table payments add column if not exists verified_by text;

create or replace function keep_payment_audit() returns trigger
language plpgsql as $$
begin
  new.stmt_amount := coalesce(new.stmt_amount, old.stmt_amount);
  new.verified_by := coalesce(nullif(new.verified_by, ''), old.verified_by);
  new.verified    := coalesce(old.verified, false) or coalesce(new.verified, false);
  return new;
end $$;

drop trigger if exists payments_keep_audit on payments;
create trigger payments_keep_audit before update on payments
  for each row execute function keep_payment_audit();

notify pgrst, 'reload schema';

-- v2.6.7 · Who took each order out.
-- Collected at the shop: who handed it over. Sent with a rider: the rider, who assigned
-- them, when it went out and when it was marked delivered. One small jsonb column.
alter table orders add column if not exists handover jsonb;
notify pgrst, 'reload schema';

-- 18_karibu15_check.sql · v2.6.7 · Karibu15 QR sign-up offer. Safe to re-run.
-- Karibu15 needs no new tables: it uses the sign-up functions from 11_qr_signup.sql and
-- 13_usiu_dec10.sql (already run). The offer itself lives in the synced 'campaigns' setting.
-- This makes sure Karibu15 is there and right: 15%, 14 days, switched on, laundry items only.
-- If it is already there, your own name / % / days are kept; it is switched on and set to
-- laundry items only (not shoes or dry cleaning).
insert into settings (branch_id, key, value)
select b.id, 'campaigns', '[]'::jsonb from branches b
where not exists (select 1 from settings s where s.branch_id = b.id and s.key = 'campaigns');

update settings s
set value = case
      when exists (select 1 from jsonb_array_elements(s.value) x where x->>'code' = 'karibu15')
      then (select jsonb_agg(case when x->>'code' = 'karibu15'
                                  then jsonb_build_object('name', 'Karibu15', 'pct', 15, 'days', 14) || x
                                       || jsonb_build_object('on', true, 'laundryOnly', true)
                                  else x end)
            from jsonb_array_elements(s.value) x)
      else s.value || jsonb_build_array(jsonb_build_object('code', 'karibu15', 'name', 'Karibu15', 'pct', 15, 'days', 14, 'on', true, 'laundryOnly', true))
    end,
    updated_at = now()
where s.key = 'campaigns' and jsonb_typeof(s.value) = 'array';

-- Check: one row per campaign (karibu15 should show pct 15, days 14, on true, laundryOnly true).
select s.branch_id, x->>'code' as code, x->>'name' as name, x->>'pct' as pct, x->>'days' as days,
       x->>'on' as switched_on, x->>'laundryOnly' as laundry_only
from settings s, jsonb_array_elements(s.value) x
where s.key = 'campaigns';
