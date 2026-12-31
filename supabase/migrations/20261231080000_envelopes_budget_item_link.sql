-- T065: card_bill budget items fund the shared card budget by account only (PB-6), with no
-- envelope of their own - lib/engine/payroll.ts's planMoveToActual deliberately left crediting
-- a real envelope to "the cards feature". Picking that up now: a card_budget-kind envelope is
-- created per budget item at move-to-actual time, so a paySource = 'card_budget' charge (CC-4,
-- CC-5) can debit it the same way an envelope-sourced charge debits any other envelope.

alter table envelopes add column budget_item_id uuid references budget_items (id) on delete cascade;
alter table envelopes add constraint envelopes_budget_item_id_key unique (budget_item_id);
alter table envelopes add constraint envelopes_card_budget_item_check check (
  (kind = 'card_budget') = (budget_item_id is not null)
);
create index envelopes_budget_item_id_idx on envelopes (budget_item_id);
