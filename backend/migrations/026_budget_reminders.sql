-- 026_budget_reminders.sql
-- Dues & Reminders: a budget expense line can carry a reminder.
--   due_day    the day of the month it's due (1-31; a short month uses its last day)
--   link_kind  / link_id   or: what it pays for - an instalment ('investment': RD, gold scheme, chit),
--              a loan EMI ('loan') or a credit card bill ('card'). Its date then comes from that schedule,
--              and it counts as paid once that month's payment is recorded.

ALTER TABLE budget_items ADD COLUMN due_day INTEGER CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31);
ALTER TABLE budget_items ADD COLUMN link_kind TEXT CHECK (link_kind IS NULL OR link_kind IN ('investment', 'loan', 'card'));
ALTER TABLE budget_items ADD COLUMN link_id INTEGER;
