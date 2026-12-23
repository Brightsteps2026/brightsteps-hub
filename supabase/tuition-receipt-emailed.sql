alter table public.tuition_receipts add column if not exists receipt_emailed_at timestamptz; -- last time the receipt was sent to the parents (23 Dec 2026)
