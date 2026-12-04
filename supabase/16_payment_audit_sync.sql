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
