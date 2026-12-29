-- Cloudflare D1 (SQLite) schema for LockSettle. Mirrors migrations 001-003.
create table if not exists wallet_sessions (
  id text primary key,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  buyer_address text not null,
  seller_address text not null,
  buyer_seed text not null,
  seller_seed text not null,
  buyer_fund_tx text,
  seller_fund_tx text,
  used_by_deal_id text,
  issuer_address text,
  mint_tx text,
  buyer_trust_tx text,
  seller_trust_tx text
);

create table if not exists deals (
  id text primary key,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  status text not null,
  template text not null,
  title text not null,
  description text not null,
  price_usd numeric not null,
  inspection_days integer not null,
  cancel_window_seconds integer not null,
  escrow_drops text not null,
  fee_usd numeric not null,
  buyer_address text not null,
  seller_address text not null,
  buyer_seed text not null,
  seller_seed text not null,
  condition_hex text not null,
  fulfillment_hex text not null,
  cancel_after integer not null,
  offer_sequence integer,
  create_tx_hash text,
  finish_tx_hash text,
  cancel_tx_hash text,
  proof text,
  terms text not null,
  dispute text,
  timeline text not null default '[]',
  buyer_token_hash text,
  seller_token_hash text,
  currency text not null default 'XRP',
  settlement_mode text not null default 'xrp_escrow',
  escrow_amount text,
  issuer_address text,
  vault_address text,
  vault_seed text,
  arbitrator_address text,
  arbitrator_seed text,
  ledger_txs text not null default '{}'
);

create table if not exists rate_limits (
  key text primary key,
  window_start text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  count integer not null default 0
);

create index if not exists deals_created_at_idx on deals (created_at desc);

create table if not exists ledger_config (
  key text primary key,
  value text not null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
