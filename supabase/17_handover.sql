-- v2.6.7 · Who took each order out.
-- Collected at the shop: who handed it over. Sent with a rider: the rider, who assigned
-- them, when it went out and when it was marked delivered. One small jsonb column.
alter table orders add column if not exists handover jsonb;
notify pgrst, 'reload schema';
