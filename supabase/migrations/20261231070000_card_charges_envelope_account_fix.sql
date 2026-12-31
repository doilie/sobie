-- T065: an envelope's balance is tracked per account (envelopes have no single account of
-- their own), so a card_charges/charge_allocations row with pay_source = 'envelope' needs an
-- account alongside the envelope to know which balance to draw down - the same gap
-- 20261230170000_payroll_income_and_item_account_fix.sql fixed for budget_items. The 'outside'
-- branch already required source_account_id; 'envelope' now requires it too (paired with
-- source_envelope_id instead of alone).

alter table card_charges drop constraint card_charges_check1;
alter table card_charges add constraint card_charges_check1 check (
  (pay_source = 'envelope' and source_envelope_id is not null and source_account_id is not null and budget_item_id is null)
  or
  (pay_source = 'card_budget' and budget_item_id is not null and source_envelope_id is null and source_account_id is null)
  or
  (pay_source = 'outside' and source_account_id is not null and source_envelope_id is null and budget_item_id is null)
  or
  (pay_source = 'unallocated' and source_envelope_id is null and budget_item_id is null and source_account_id is null)
);

alter table charge_allocations drop constraint charge_allocations_check;
alter table charge_allocations add constraint charge_allocations_check check (
  (pay_source = 'envelope' and source_envelope_id is not null and source_account_id is not null and budget_item_id is null)
  or
  (pay_source = 'card_budget' and budget_item_id is not null and source_envelope_id is null and source_account_id is null)
  or
  (pay_source = 'outside' and source_account_id is not null and source_envelope_id is null and budget_item_id is null)
);
