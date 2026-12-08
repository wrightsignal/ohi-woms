-- Staff can delete approved quotes as well as drafts (e.g. an add-on the customer
-- dropped). Sent, declined and revised quotes are still kept as a record.
drop policy "Staff delete draft quotes" on public.quotes;

create policy "Staff delete draft or approved quotes" on public.quotes for delete to authenticated
  using ((select private.is_staff()) and status in ('draft', 'approved'));
