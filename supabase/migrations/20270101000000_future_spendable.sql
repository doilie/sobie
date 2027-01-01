-- T115 [US6]: Future Spendable envelopes (FS-1). Schema only - release is manual (research.md
-- §13), so there's no scheduled job here, just the envelope kind, what it releases into and
-- when it's planned to, and the transaction column the forecast (FS-3) reads that plan from.
-- Neither release_target_envelope_id nor release_offset_days is cross-checked against the
-- target envelope's own kind at the DB layer, matching how target_envelope_id already isn't
-- checked against target_kind for the pre-existing 'envelope'/'spendable' cases below - the
-- owner-facing pickers (T122) are what keep the choices sensible, same as today.

alter table envelopes drop constraint envelopes_kind_check;
alter table envelopes add constraint envelopes_kind_check check (
  kind in ('spendable', 'fund', 'cc_payment', 'card_budget', 'future_spendable')
);

alter table envelopes add column release_target_envelope_id uuid references envelopes (id) on delete restrict;
alter table envelopes add column release_offset_days integer;
alter table envelopes add constraint envelopes_future_spendable_check check (
  (kind = 'future_spendable') = (release_target_envelope_id is not null)
  and (kind = 'future_spendable') = (release_offset_days is not null)
);

-- FS-1/FS-3: the planned release date an inflow into a future_spendable envelope is earmarked
-- for, stamped at move-to-actual time (payroll.pay_date + the target envelope's
-- release_offset_days) so the forecast can look ahead to it. Release itself is a later, separate,
-- manual ledger write (FS-2) that doesn't touch this column - it's never updated once set.
alter table transactions add column release_on date;

alter table budget_items drop constraint budget_items_target_kind_check;
alter table budget_items add constraint budget_items_target_kind_check check (
  target_kind in ('envelope', 'card_bill', 'spendable', 'future_spendable')
);
alter table budget_items drop constraint budget_items_check;
alter table budget_items add constraint budget_items_check check (
  (target_kind = 'card_bill' and account_id is not null and target_envelope_id is null)
  or
  (target_kind in ('envelope', 'spendable', 'future_spendable') and target_envelope_id is not null and account_id is not null)
);
