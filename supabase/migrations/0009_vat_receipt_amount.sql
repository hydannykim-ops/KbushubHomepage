alter table public.vehicle_internal
  add column if not exists vat_receipt_amount numeric(14, 2);
