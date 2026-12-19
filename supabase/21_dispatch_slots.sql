-- v2.7.4 · Pickup & Delivery: the day of each job, and the pickup contact.
-- Before this the day stayed on the laptop that scheduled it, so the other laptops showed
-- "date estimated · check". Pickups now take a phone number (required) and a name (optional)
-- for people who are not yet customers.
alter table dispatch add column if not exists slot_date     text default '';
alter table dispatch add column if not exists contact_name  text default '';
alter table dispatch add column if not exists contact_phone text default '';
notify pgrst, 'reload schema';
