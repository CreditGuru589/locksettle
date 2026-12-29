# LockSettle

LockSettle (`locksettle.com`) is a non-custodial online escrow for peer-to-peer and B2B sales. The default settlement currency is RLUSD, a dollar-pegged stablecoin, so the sale amount has zero crypto price volatility while funds sit in escrow. XRP remains available as a secondary currency. The seller submits delivery proof. The buyer approves, and settlement reaches the seller in 3–5 seconds. The platform does not take custody of the sale proceeds.

This repository runs a live XRPL Testnet demonstration.

## What the demo does

- Landing page with a fee-savings calculator for RLUSD sales from $500 to $250,000.
- Four sale templates: Domain Name Sale, Vehicle Sale, Freelance Milestone, and High-Value Goods.
- A server-side deal-terms engine that drafts an escrow agreement summary, a delivery proof checklist, and dispute evidence requirements. No API key is required.
- One-click Testnet sandbox wallets, funded by the official faucet at `https://faucet.altnet.rippletest.net/accounts`. Funding also opens RLUSD trust lines and mints demo Testnet RLUSD to the buyer.
- RLUSD Token Escrow (`XLS-85`): real `EscrowCreate` with an RLUSD IOU amount, a PREIMAGE-SHA-256 crypto-condition, and `CancelAfter`.
- RLUSD 2-of-3 Multi-Sig Vault: dedicated vault, `SignerListSet` with quorum 2, master key disabled, then a multi-signed `Payment` release.
- Optional XRP native escrow with `EscrowCreate`, `EscrowFinish`, and `EscrowCancel`.
- Seller proof submission, then buyer approval that settles RLUSD or XRP to the seller.
- Dispute freeze, evidence-package export, and cancellation after `CancelAfter`.
- Deal pages at `/deal/<id>` that persist across refreshes.

## RLUSD modes

- **Native Token Escrow (`XLS-85`)** is the Testnet default. The demo provisions a Testnet RLUSD issuer with `DefaultRipple` and `AllowTrustLineLocking`, then locks the issued RLUSD amount on-ledger. This path is ready for Mainnet when Ripple enables `AllowTrustLineLocking` on the Mainnet RLUSD issuer.
- **2-of-3 Multi-Sig Vault** works with live Mainnet RLUSD today. Buyer, seller, and a neutral arbitrator each have weight 1. Quorum is 2. The vault master key is disabled after the signer list is set.

Demo Testnet RLUSD is issued by LockSettle’s Testnet issuer. It is not Ripple’s Mainnet RLUSD.

## Fees shown in the calculator

- Escrow.com: standard tiered estimate from the published USD schedule (rate and minimum by band).
- LockSettle: 0.25%, $15 minimum, $250 cap, plus an XRPL network fee under $0.001.

RLUSD deal amounts match the sale price 1:1. The optional XRP Testnet lock uses a scaled XRP amount so a faucet-funded wallet can cover that path.

## Sandbox signing

Testnet demo wallets are created for the reviewer. Their seeds stay on the server and are not shown in the UI. That lets a reviewer finish a real Testnet settlement without installing a wallet.

Mainnet signing is designed for the party’s own wallet, including passkey wallets and Xaman. LockSettle prepares the transaction. The party signs it.

## Hosting

The public demo runs on Cloudflare Pages at `https://locksettle.pages.dev`. Deal data is stored in a Cloudflare D1 database bound to the Pages project as `DB` (`migrations/d1_schema.sql`).

Cloudflare changes:

- The Next.js app is built with the OpenNext Cloudflare adapter and deployed as a Pages advanced-mode `_worker.js`. `_routes.json` lets Pages serve `/_next/static/*` and the public files directly.
- `src/lib/db.ts` uses the D1 binding and translates the app's Postgres queries to SQLite.
- `next.config.ts` points the XRPL library's WebSocket and hash helpers to their browser builds (`cf/`), because the Node builds are not available on Cloudflare Workers.

## Build for Cloudflare Pages

```bash
npm install
npm run build:cloudflare
```

The worker entry is `.open-next/worker.js` and the static assets are in `.open-next/assets`.

## Network

- WebSocket: `wss://s.altnet.rippletest.net:51233`
- Explorer: `https://testnet.xrpl.org`

Testnet XRP and demo RLUSD have no monetary value.
