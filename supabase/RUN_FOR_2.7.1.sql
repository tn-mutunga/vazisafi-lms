-- RUN_FOR_2.7.1.sql · paste ALL into Supabase → SQL Editor → Run. Safe to re-run.
-- (RUN_FOR_2.7.1 = 19_owner_deletes.sql. Karibu15 and earlier changes were already run on 4 Dec.)

-- 19_owner_deletes.sql · v2.7.1 · Safe to re-run.
-- 1) Deletions done in Management (with the PIN) were refused by the cloud and came back,
--    because the laptops sign in with the shop login and only "owner" logins may delete.
--    This makes the shop login an owner, so a Management delete sticks on every laptop.
--    (The Management PIN in the app still guards who can delete.)
update members set role = 'owner'
where user_id in (select id from auth.users where email = 'vazisafi.thikard@gmail.com');

-- 2) Remove the four Karibu15 test sign-ups (Bb, Qq, Tt, Timoh). Every laptop drops them
--    on its next sync. Take a name out of the list if it is a real customer.
delete from customers
where source = 'karibu15' and name in ('Bb', 'Qq', 'Tt', 'Timoh');

-- 3) Check: who is who (role should say owner for both emails).
select u.email, m.role
from members m join auth.users u on u.id = m.user_id
order by u.email;
