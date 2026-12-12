-- 20_corporate_signups.sql · Corporate QR sign-ups get the Corporate tier. Safe to re-run.
-- The sign-up page marks a Corporate choice as "Corporate · <residence>" (or just "Corporate").
-- This turns that into tier = Corporate and keeps only the residence as the location.
create or replace function corporate_signup_tier() returns trigger language plpgsql as $$
begin
  if new.location ~* '^\s*corporate\s*(·|$)' then
    new.segment  := 'corporate';
    new.location := btrim(regexp_replace(new.location, '^\s*corporate\s*·?\s*', '', 'i'));
  end if;
  return new;
end $$;
drop trigger if exists customers_corporate_signup on customers;
create trigger customers_corporate_signup before insert or update of location on customers
  for each row execute function corporate_signup_tier();

-- Fix the sign-ups already made (e.g. Tim Mutunga · "Corporate · Westlands").
update customers set location = location where location ~* '^\s*corporate\s*(·|$)';

select name, segment, location from customers where segment = 'corporate' order by name;
