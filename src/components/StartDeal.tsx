"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { DealTerms } from "@/lib/deal-engine";
import { demoEscrowXrp, formatRlusd, formatUsd, quoteFees } from "@/lib/fees";
import { TEMPLATES, type TemplateId } from "@/lib/templates";

type Currency = "RLUSD" | "XRP";
type SettlementMode = "token_escrow" | "multisig";

type WalletView = {
  address: string;
  balanceXrp: number;
  balanceRlusd?: number;
  explorerUrl: string;
  trustExplorerUrl?: string | null;
};

type FundedSession = {
  sessionId: string;
  issuer?: { address: string; explorerUrl: string; note: string };
  mint?: { amount: string; txHash: string; explorerUrl: string };
  buyer: WalletView;
  seller: WalletView;
};

const TEMPLATE_DEFAULTS: Record<TemplateId, { title: string; description: string; priceUsd: number }> = {
  physical: {
    title: "2018 Honda Civic, clean title",
    description:
      "Private sale of a 2018 Honda Civic with a clean title. Seller ships or delivers with tracked transport. Buyer inspects the vehicle and title before release.",
    priceUsd: 15000,
  },
  digital: {
    title: "northstar.example domain transfer",
    description:
      "Sale of the domain northstar.example. Seller starts the registrar transfer. Buyer confirms WHOIS or admin control before release.",
    priceUsd: 2500,
  },
  services: {
    title: "Landing page design milestone",
    description:
      "Freelance milestone for a marketing landing page. Seller delivers the design files and a preview link. Buyer reviews the milestone before release.",
    priceUsd: 500,
  },
  custom: {
    title: "Vintage dive watch, full set",
    description:
      "Private sale of a vintage dive watch with box and papers. Seller ships with tracked insured delivery. Buyer inspects the watch and papers before release.",
    priceUsd: 8000,
  },
};

export function StartDeal({ initialTemplate }: { initialTemplate: TemplateId }) {
  const router = useRouter();
  const [template, setTemplate] = useState<TemplateId>(initialTemplate);
  const [title, setTitle] = useState(TEMPLATE_DEFAULTS[initialTemplate].title);
  const [description, setDescription] = useState(TEMPLATE_DEFAULTS[initialTemplate].description);
  const [priceUsd, setPriceUsd] = useState(TEMPLATE_DEFAULTS[initialTemplate].priceUsd);
  const [inspectionDays, setInspectionDays] = useState(3);
  const [demoCancelWindow, setDemoCancelWindow] = useState(false);
  const [currency, setCurrency] = useState<Currency>("RLUSD");
  const [settlementMode, setSettlementMode] = useState<SettlementMode>("token_escrow");
  const [terms, setTerms] = useState<DealTerms | null>(null);
  const [session, setSession] = useState<FundedSession | null>(null);
  const [busy, setBusy] = useState<"terms" | "wallets" | "lock" | null>(null);
  const [error, setError] = useState("");

  const quote = useMemo(() => quoteFees(priceUsd), [priceUsd]);
  const escrowXrp = useMemo(() => demoEscrowXrp(priceUsd), [priceUsd]);

  async function generateTerms() {
    setBusy("terms");
    setError("");
    try {
      const response = await fetch("/api/terms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ template, title, description, priceUsd, inspectionDays }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not draft terms");
      setTerms(payload.terms);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not draft terms");
    } finally {
      setBusy(null);
    }
  }

  async function fundWallets() {
    setBusy("wallets");
    setError("");
    try {
      const response = await fetch("/api/wallets", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not fund Testnet wallets");
      setSession(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fund Testnet wallets");
    } finally {
      setBusy(null);
    }
  }

  async function lockEscrow() {
    if (!session) return;
    setBusy("lock");
    setError("");
    try {
      if (!terms) await generateTerms();
      const response = await fetch("/api/deals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: session.sessionId,
          template,
          title,
          description,
          priceUsd,
          inspectionDays,
          demoCancelWindow,
          currency,
          settlementMode: currency === "XRP" ? "xrp_escrow" : settlementMode,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not lock the escrow");
      window.localStorage.setItem(
        `locksettle:${payload.deal.id}`,
        JSON.stringify({ buyerToken: payload.buyerToken, sellerToken: payload.sellerToken }),
      );
      router.push(`/deal/${payload.deal.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not lock the escrow");
      setBusy(null);
    }
  }

  return (
    <main className="shell" style={{ paddingTop: 32 }}>
      <div className="eyebrow">New Testnet deal</div>
      <h1 style={{ marginTop: 12, fontSize: "clamp(32px, 5vw, 48px)" }}>
        Draft terms, then lock RLUSD.
      </h1>
      <p className="lede">
        RLUSD is the default settlement currency. Zero crypto price volatility while funds sit in
        escrow. The deal-terms engine runs on the server and needs no API key. Sandbox mode funds
        real XRPL Testnet wallets, opens RLUSD trust lines, and settles on-ledger.
      </p>

      <div className="grid-2" style={{ marginTop: 24 }}>
        <section className="card stack">
          <h2 style={{ fontSize: 24 }}>Sale details</h2>
          <label className="field">
            Template
            <select
              value={template}
              onChange={(event) => {
                const next = event.target.value as TemplateId;
                setTemplate(next);
                setTitle(TEMPLATE_DEFAULTS[next].title);
                setDescription(TEMPLATE_DEFAULTS[next].description);
                setPriceUsd(TEMPLATE_DEFAULTS[next].priceUsd);
                setTerms(null);
              }}
            >
              {TEMPLATES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Item or service
            <input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="field">
            Description
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <div className="grid-2">
            <label className="field">
              Price (RLUSD)
              <input
                type="number"
                min={500}
                max={250000}
                value={priceUsd}
                onChange={(event) => setPriceUsd(Number(event.target.value))}
              />
            </label>
            <label className="field">
              Inspection window (days)
              <input
                type="number"
                min={1}
                max={14}
                value={inspectionDays}
                onChange={(event) => setInspectionDays(Number(event.target.value))}
              />
            </label>
          </div>
          <label className="field">
            Settlement currency
            <select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>
              <option value="RLUSD">RLUSD — dollar-pegged stablecoin (default)</option>
              <option value="XRP">XRP — secondary currency</option>
            </select>
          </label>
          {currency === "RLUSD" ? (
            <label className="field">
              RLUSD settlement mode
              <select
                value={settlementMode}
                onChange={(event) => setSettlementMode(event.target.value as SettlementMode)}
              >
                <option value="token_escrow">Native Token Escrow (XLS-85) — default on Testnet</option>
                <option value="multisig">2-of-3 Multi-Sig Vault — Mainnet RLUSD ready</option>
              </select>
            </label>
          ) : null}
          <label className="check">
            <input
              type="checkbox"
              checked={demoCancelWindow}
              onChange={(event) => setDemoCancelWindow(event.target.checked)}
            />
            <span>
              Use a 3-minute Testnet CancelAfter so a reviewer can test cancellation without waiting
              out the inspection window.
            </span>
          </label>
          <p className="small muted">
            LockSettle fee {formatUsd(quote.lockSettleFeeUsd)}.{" "}
            {currency === "RLUSD"
              ? `Locks ${formatRlusd(quote.amountUsd)}. Zero crypto price volatility while funds sit in escrow.`
              : `Testnet lock amount ${escrowXrp} XRP, scaled from the sale price so a faucet-funded wallet can cover it. Deal price stays ${formatUsd(quote.amountUsd)}.`}
          </p>
          {currency === "RLUSD" ? (
            <p className="small muted">
              {settlementMode === "token_escrow"
                ? "XLS-85 Token Escrow locks the RLUSD IOU on-ledger. This is the Testnet default and is ready for Mainnet when the RLUSD issuer enables AllowTrustLineLocking."
                : "The 2-of-3 vault works with live Mainnet RLUSD today. Buyer, Seller, and a neutral arbitrator each have weight 1. Quorum is 2. The vault master key is disabled after SignerListSet."}
            </p>
          ) : null}
          <button className="btn btn-navy" type="button" onClick={generateTerms} disabled={busy !== null}>
            {busy === "terms" ? "Drafting terms…" : "Generate agreement and checklist"}
          </button>
        </section>

        <section className="card stack">
          <h2 style={{ fontSize: 24 }}>Testnet sandbox</h2>
          <div className="notice">
            Sandbox mode funds real Buyer and Seller Testnet accounts, opens RLUSD trust lines, and
            mints demo RLUSD to the Buyer. Mainnet deals are signed in the party’s own passkey or
            Xaman wallet. LockSettle does not custody Mainnet funds.
          </div>
          <button className="btn btn-primary" type="button" onClick={fundWallets} disabled={busy !== null}>
            {busy === "wallets" ? "Funding wallets and minting RLUSD…" : "Fund Testnet Demo Wallets"}
          </button>
          {session ? (
            <div className="stack">
              <WalletCard label="Buyer" wallet={session.buyer} />
              <WalletCard label="Seller" wallet={session.seller} />
              {session.issuer ? (
                <div>
                  <div className="kicker">Testnet RLUSD issuer</div>
                  <div className="mono">{session.issuer.address}</div>
                  <p className="small muted">{session.issuer.note}</p>
                  <a className="small" href={session.issuer.explorerUrl} target="_blank" rel="noreferrer">
                    View issuer on Testnet explorer
                  </a>
                </div>
              ) : null}
              {session.mint ? (
                <a className="small" href={session.mint.explorerUrl} target="_blank" rel="noreferrer">
                  Mint {session.mint.amount} RLUSD to the Buyer
                </a>
              ) : null}
            </div>
          ) : (
            <p className="small muted">
              Funding calls the official Testnet faucet, submits TrustSet for RLUSD, and mints demo
              RLUSD. Live balances are read from wss://s.altnet.rippletest.net:51233.
            </p>
          )}
          <button
            className="btn btn-navy"
            type="button"
            onClick={lockEscrow}
            disabled={!session || busy !== null}
          >
            {busy === "lock"
              ? settlementMode === "multisig" && currency === "RLUSD"
                ? "Creating 2-of-3 vault…"
                : "Submitting EscrowCreate…"
              : currency === "RLUSD"
                ? "Lock RLUSD on XRPL Testnet"
                : "Lock XRP escrow on XRPL Testnet"}
          </button>
        </section>
      </div>

      {error ? <p className="error" style={{ marginTop: 16 }}>{error}</p> : null}

      {terms ? (
        <section className="section">
          <h2>Generated deal terms</h2>
          <p className="sub">{terms.releaseRule}</p>
          <div className="grid-3">
            <article className="card">
              <h3>Escrow Agreement Summary</h3>
              <ul className="list">
                {terms.agreementSummary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
            <article className="card">
              <h3>Delivery Proof Checklist</h3>
              <ul className="list">
                {terms.proofChecklist.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
            <article className="card">
              <h3>Dispute Evidence Requirements</h3>
              <ul className="list">
                {terms.disputeEvidence.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
          </div>
        </section>
      ) : null}
    </main>
  );
}

function WalletCard({ label, wallet }: { label: string; wallet: WalletView }) {
  return (
    <div>
      <div className="row-between">
        <strong>{label}</strong>
        <span className="pill pill-good">
          {(wallet.balanceRlusd ?? 0).toLocaleString("en-US")} RLUSD
        </span>
      </div>
      <div className="small muted">{wallet.balanceXrp.toFixed(2)} XRP for fees and reserves</div>
      <div className="mono">{wallet.address}</div>
      <a className="small" href={wallet.explorerUrl} target="_blank" rel="noreferrer">
        View account on Testnet explorer
      </a>
      {wallet.trustExplorerUrl ? (
        <>
          {" · "}
          <a className="small" href={wallet.trustExplorerUrl} target="_blank" rel="noreferrer">
            TrustSet
          </a>
        </>
      ) : null}
    </div>
  );
}
