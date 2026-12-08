-- A job can have several approved quotes (e.g. the main scope plus add-ons).
-- The job's approved total is the sum of them; revised quotes drop out of it.
drop index if exists public.quotes_one_approved_per_service_call;
