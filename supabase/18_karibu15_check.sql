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
