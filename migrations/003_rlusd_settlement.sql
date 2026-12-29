alter table deals add column if not exists currency text not null default 'XRP';
alter table deals add column if not exists settlement_mode text not null default 'xrp_escrow';
alter table deals add column if not exists escrow_amount text;
alter table deals add column if not exists issuer_address text;
alter table deals add column if not exists vault_address text;
alter table deals add column if not exists vault_seed text;
alter table deals add column if not exists arbitrator_address text;
alter table deals add column if not exists arbitrator_seed text;
alter table deals add column if not exists ledger_txs jsonb not null default '{}'::jsonb;

alter table wallet_sessions add column if not exists issuer_address text;
alter table wallet_sessions add column if not exists mint_tx text;
alter table wallet_sessions add column if not exists buyer_trust_tx text;
alter table wallet_sessions add column if not exists seller_trust_tx text;

create table if not exists ledger_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
