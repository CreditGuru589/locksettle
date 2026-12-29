create table if not exists wallet_sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  buyer_address text not null,
  seller_address text not null,
  buyer_seed text not null,
  seller_seed text not null,
  buyer_fund_tx text,
  seller_fund_tx text,
  used_by_deal_id text
);

create table if not exists deals (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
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
  cancel_after bigint not null,
  offer_sequence integer,
  create_tx_hash text,
  finish_tx_hash text,
  cancel_tx_hash text,
  proof jsonb,
  terms jsonb not null,
  dispute jsonb,
  timeline jsonb not null default '[]'::jsonb
);

create table if not exists rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);

create index if not exists deals_created_at_idx on deals (created_at desc);
