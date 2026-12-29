"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PublicDeal } from "@/lib/deals";
import { formatRlusd, formatUsd } from "@/lib/fees";
import { templateById } from "@/lib/templates";

export function DealRoom({ dealId }: { dealId: string }) {
  const [deal, setDeal] = useState<PublicDeal | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [proof, setProof] = useState({ carrier: "", trackingNumber: "", transferUrl: "", notes: "" });
  const [dispute, setDispute] = useState({ openedBy: "buyer", reason: "", evidenceNotes: "" });
  const [keys, setKeys] = useState<{ buyerToken: string; sellerToken: string } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`locksettle:${dealId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { buyerToken?: string; sellerToken?: string };
      if (parsed.buyerToken && parsed.sellerToken) {
        setKeys({ buyerToken: parsed.buyerToken, sellerToken: parsed.sellerToken });
      }
    } catch {
      setKeys(null);
    }
  }, [dealId]);

  const load = useCallback(async () => {
    const response = await fetch(`/api/deals/${dealId}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Deal not found");
    setDeal(payload.deal);
  }, [dealId]);

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Deal not found"));
    const timer = window.setInterval(() => {
      load().catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  const allChecked = useMemo(() => {
    if (!deal) return false;
    return deal.terms.proofChecklist.every((_, index) => checked[index]);
  }, [checked, deal]);

  async function post(path: string, body?: Record<string, unknown>) {
    setBusy(path);
    setError("");
    try {
      if (!keys) {
        throw new Error("Open this deal in the browser that created it to submit proof, release, dispute, or cancel.");
      }
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(body ?? {}),
          buyerToken: keys.buyerToken,
          sellerToken: keys.sellerToken,
          partyToken: keys.buyerToken,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Request failed");
      setDeal(payload.deal);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy("");
    }
  }

  if (!deal && !error) {
    return (
      <main className="shell" style={{ paddingTop: 40 }}>
        <p className="muted">Loading deal…</p>
      </main>
    );
  }

  if (!deal) {
    return (
      <main className="shell" style={{ paddingTop: 40 }}>
        <p className="error">{error}</p>
      </main>
    );
  }

  const template = templateById(deal.template);
  const closed = deal.status === "settled" || deal.status === "cancelled";
  const settling = deal.status === "releasing";

  return (
    <main className="shell" style={{ paddingTop: 32 }}>
      <div className="row-between">
        <div>
          <div className="eyebrow">{template.name}</div>
          <h1 style={{ marginTop: 12, fontSize: "clamp(30px, 4vw, 44px)" }}>{deal.title}</h1>
        </div>
        <StatusPill status={deal.status} />
      </div>
      <p className="lede">{deal.description}</p>
      <p className="small muted">
        Deal link stays available at <span className="mono">/deal/{deal.id}</span>. Balances refresh
        from XRPL Testnet.
      </p>

      {error ? <p className="error">{error}</p> : null}
      {settling ? (
        <p className="notice">
          Settlement is in progress.{" "}
          {deal.settlementMode === "multisig"
            ? "A 2-of-3 Payment is being submitted to XRPL Testnet."
            : "EscrowFinish is being submitted to XRPL Testnet."}
        </p>
      ) : null}
      {!keys ? (
        <p className="notice">
          This link can show the deal. Proof, release, dispute, and cancel stay with the browser that created it.
        </p>
      ) : null}

      <section className="grid-3" style={{ marginTop: 20 }}>
        <article className="card">
          <div className="kicker">Sale price</div>
          <div className="metric">
            {deal.currency === "RLUSD" ? formatRlusd(deal.priceUsd) : formatUsd(deal.priceUsd)}
          </div>
          <p className="small muted">
            {deal.currency === "RLUSD"
              ? "Zero crypto price volatility while funds sit in escrow."
              : "Secondary XRP settlement."}{" "}
            LockSettle fee {formatUsd(deal.feeUsd)}
          </p>
        </article>
        <article className="card">
          <div className="kicker">Buyer balance</div>
          <div className="metric">
            {deal.currency === "RLUSD"
              ? formatRlusdBalance(deal.buyerBalanceRlusd)
              : formatBalance(deal.buyerBalanceXrp)}
          </div>
          {deal.currency === "RLUSD" ? (
            <p className="small muted">{formatBalance(deal.buyerBalanceXrp)}</p>
          ) : null}
          <div className="mono">{deal.buyerAddress}</div>
        </article>
        <article className="card">
          <div className="kicker">Seller balance</div>
          <div className="metric">
            {deal.currency === "RLUSD"
              ? formatRlusdBalance(deal.sellerBalanceRlusd)
              : formatBalance(deal.sellerBalanceXrp)}
          </div>
          {deal.currency === "RLUSD" ? (
            <p className="small muted">{formatBalance(deal.sellerBalanceXrp)}</p>
          ) : null}
          <div className="mono">{deal.sellerAddress}</div>
        </article>
      </section>

      <section className="card stack" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 24 }}>On-ledger settlement</h2>
        <p className="small muted">
          {deal.currency === "RLUSD"
            ? `Locked amount ${Number(deal.escrowAmount).toLocaleString("en-US")} RLUSD.`
            : `Locked amount ${deal.escrowXrp} Testnet XRP.`}{" "}
          Mode: {modeLabel(deal.settlementMode)}. CancelAfter{" "}
          {new Date(deal.cancelAfterIso).toLocaleString()}.
        </p>
        {deal.settlementMode !== "multisig" ? (
          <>
            <Fact label="OfferSequence" value={deal.offerSequence?.toString() ?? "—"} />
            <Fact label="Condition" value={deal.conditionHex} />
            {deal.fulfillmentHex ? <Fact label="Fulfillment" value={deal.fulfillmentHex} /> : null}
          </>
        ) : (
          <>
            <Fact label="Vault" value={deal.vaultAddress ?? "—"} />
            <Fact label="Vault RLUSD" value={formatRlusdBalance(deal.vaultBalanceRlusd)} />
            <Fact label="Neutral arbitrator" value={deal.arbitratorAddress ?? "—"} />
          </>
        )}
        {deal.issuerAddress ? <Fact label="RLUSD issuer" value={deal.issuerAddress} /> : null}
        <TxFact
          label={deal.settlementMode === "multisig" ? "Vault funding Payment" : "EscrowCreate"}
          hash={deal.createTxHash}
          href={deal.createExplorerUrl}
        />
        <TxFact
          label={deal.settlementMode === "multisig" ? "2-of-3 release Payment" : "EscrowFinish"}
          hash={deal.finishTxHash}
          href={deal.finishExplorerUrl}
        />
        <TxFact
          label={deal.settlementMode === "multisig" ? "2-of-3 refund Payment" : "EscrowCancel"}
          hash={deal.cancelTxHash}
          href={deal.cancelExplorerUrl}
        />
        {deal.ledgerTxs
          .filter((tx) => tx.hash !== deal.createTxHash && tx.hash !== deal.finishTxHash && tx.hash !== deal.cancelTxHash)
          .map((tx) => (
            <TxFact key={`${tx.label}-${tx.hash}`} label={ledgerLabel(tx.label)} hash={tx.hash} href={tx.explorerUrl} />
          ))}
      </section>

      <section className="grid-2" style={{ marginTop: 16 }}>
        <article className="card stack">
          <h2 style={{ fontSize: 24 }}>Seller: submit delivery proof</h2>
          <p className="small muted">{template.proofLabel}</p>
          {deal.template === "physical" ? (
            <div className="grid-2">
              <label className="field">
                Carrier
                <input
                  value={proof.carrier}
                  onChange={(event) => setProof({ ...proof, carrier: event.target.value })}
                  disabled={closed}
                />
              </label>
              <label className="field">
                Tracking number
                <input
                  value={proof.trackingNumber}
                  onChange={(event) => setProof({ ...proof, trackingNumber: event.target.value })}
                  disabled={closed}
                />
              </label>
            </div>
          ) : (
            <label className="field">
              Transfer or deliverable URL
              <input
                value={proof.transferUrl}
                onChange={(event) => setProof({ ...proof, transferUrl: event.target.value })}
                placeholder="https://"
                disabled={closed}
              />
            </label>
          )}
          <label className="field">
            Notes
            <textarea
              value={proof.notes}
              onChange={(event) => setProof({ ...proof, notes: event.target.value })}
              disabled={closed}
            />
          </label>
          <button
            className="btn btn-navy"
            type="button"
            disabled={closed || deal.status === "disputed" || busy !== ""}
            onClick={() => post(`/api/deals/${deal.id}/proof`, proof)}
          >
            {busy.includes("/proof") ? "Saving proof…" : "Submit delivery proof"}
          </button>
          {deal.proof ? (
            <p className="small muted">
              Proof on file from {new Date(deal.proof.submittedAt).toLocaleString()}. {deal.proof.notes}
              {deal.proof.transferUrl ? ` ${deal.proof.transferUrl}` : ""}
              {deal.proof.trackingNumber ? ` Tracking ${deal.proof.trackingNumber}.` : ""}
            </p>
          ) : null}
        </article>

        <article className="card stack">
          <h2 style={{ fontSize: 24 }}>Buyer: review and release</h2>
          <p className="small muted">{deal.terms.releaseRule}</p>
          {deal.terms.proofChecklist.map((item, index) => (
            <label className="check" key={item}>
              <input
                type="checkbox"
                checked={Boolean(checked[index])}
                onChange={(event) => setChecked({ ...checked, [index]: event.target.checked })}
                disabled={closed}
              />
              <span>{item}</span>
            </label>
          ))}
          <button
            className="btn btn-primary"
            type="button"
            disabled={
              closed ||
              settling ||
              deal.status !== "proof_submitted" ||
              !allChecked ||
              busy !== ""
            }
            onClick={() =>
              post(`/api/deals/${deal.id}/release`, {
                checklistConfirmed: allChecked,
                checkedCount: deal.terms.proofChecklist.filter((_, index) => checked[index]).length,
              })
            }
          >
            {busy.includes("/release")
              ? deal.settlementMode === "multisig"
                ? "Submitting 2-of-3 Payment…"
                : "Submitting EscrowFinish…"
              : "Approve & Release Funds"}
          </button>
          <p className="small muted">
            {deal.settlementMode === "multisig"
              ? "Approval submits a real 2-of-3 Payment signed by Buyer and Seller. The vault master key stays disabled."
              : "Approval submits a real EscrowFinish with the cryptographic fulfillment. The fulfillment stays hidden until settlement."}
          </p>
        </article>
      </section>

      <section className="grid-2" style={{ marginTop: 16 }}>
        <article className="card stack">
          <h2 style={{ fontSize: 24 }}>Dispute guardrail</h2>
          <p className="small muted">
            Opening a dispute freezes release. LockSettle organizes the evidence package for a 2-of-3
            review by buyer, seller, and a neutral arbiter. The drafting engine never releases
            disputed funds.
          </p>
          {deal.dispute?.status === "open" ? (
            <div className="notice">
              Dispute open since {new Date(deal.dispute.openedAt).toLocaleString()}. {deal.dispute.reason}
            </div>
          ) : null}
          <label className="field">
            Opened by
            <select
              value={dispute.openedBy}
              onChange={(event) => setDispute({ ...dispute, openedBy: event.target.value })}
              disabled={closed}
            >
              <option value="buyer">Buyer</option>
              <option value="seller">Seller</option>
            </select>
          </label>
          <label className="field">
            Reason
            <input
              value={dispute.reason}
              onChange={(event) => setDispute({ ...dispute, reason: event.target.value })}
              disabled={closed}
            />
          </label>
          <label className="field">
            Evidence notes
            <textarea
              value={dispute.evidenceNotes}
              onChange={(event) => setDispute({ ...dispute, evidenceNotes: event.target.value })}
              disabled={closed}
            />
          </label>
          <div className="hero-actions">
            <button
              className="btn btn-ghost"
              type="button"
              disabled={closed || deal.dispute?.status === "open" || busy !== ""}
              onClick={() => post(`/api/deals/${deal.id}/dispute`, dispute)}
            >
              Open dispute
            </button>
            <a className="btn btn-ghost" href={`/api/deals/${deal.id}/evidence`}>
              Export evidence package
            </a>
            {deal.dispute?.status === "open" ? (
              <button
                className="btn btn-ghost"
                type="button"
                disabled={busy !== ""}
                onClick={() => post(`/api/deals/${deal.id}/dispute`, { action: "withdraw" })}
              >
                Withdraw dispute
              </button>
            ) : null}
            {deal.dispute?.status === "open" && deal.settlementMode === "multisig" ? (
              <>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={busy !== ""}
                  onClick={() => post(`/api/deals/${deal.id}/refund`)}
                >
                  Refund buyer after both parties agree
                </button>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={busy !== ""}
                  onClick={() => post(`/api/deals/${deal.id}/arbitrate`)}
                >
                  Release to seller after both parties agree
                </button>
              </>
            ) : null}
          </div>
        </article>

        <article className="card stack">
          <h2 style={{ fontSize: 24 }}>Cancel after expiry</h2>
          <p className="small muted">
            If the buyer does not approve, cancellation returns the locked{" "}
            {deal.currency === "RLUSD" ? "RLUSD" : "XRP"} to the buyer after CancelAfter. The button
            stays unavailable until that ledger time.
          </p>
          <button
            className="btn btn-ghost"
            type="button"
            disabled={!deal.cancelAvailable || busy !== ""}
            onClick={() => post(`/api/deals/${deal.id}/cancel`)}
          >
            {busy.includes("/cancel")
              ? deal.settlementMode === "multisig"
                ? "Submitting 2-of-3 refund…"
                : "Submitting EscrowCancel…"
              : "Cancel escrow and return funds"}
          </button>
          <h3>Timeline</h3>
          <ul className="list">
            {deal.timeline.map((event) => (
              <li key={`${event.at}-${event.label}`}>
                <strong>{event.label}</strong>
                <div className="small muted">
                  {new Date(event.at).toLocaleString()}
                  {event.detail ? ` · ${event.detail}` : ""}
                </div>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="section">
        <h2>Agreement and evidence rules</h2>
        <div className="grid-2">
          <article className="card">
            <h3>Escrow Agreement Summary</h3>
            <ul className="list">
              {deal.terms.agreementSummary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
          <article className="card">
            <h3>Dispute Evidence Requirements</h3>
            <ul className="list">
              {deal.terms.disputeEvidence.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </main>
  );
}

function StatusPill({ status }: { status: PublicDeal["status"] }) {
  const label = {
    locked: "Funds locked",
    proof_submitted: "Proof submitted",
    releasing: "Settling",
    disputed: "Dispute open",
    settled: "Settled",
    cancelled: "Cancelled",
  }[status];
  const tone =
    status === "settled" ? "pill-good" : status === "disputed" || status === "cancelled" ? "pill-warn" : "";
  return <span className={`pill ${tone}`}>{label}</span>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="kicker">{label}</div>
      <div className="mono">{value}</div>
    </div>
  );
}

function TxFact({ label, hash, href }: { label: string; hash: string | null; href: string | null }) {
  if (!hash || !href) return null;
  return (
    <div>
      <div className="kicker">{label}</div>
      <a className="mono" href={href} target="_blank" rel="noreferrer">
        {hash}
      </a>
    </div>
  );
}

function formatBalance(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(2)} XRP`;
}

function formatRlusdBalance(value: number | null): string {
  return value == null ? "—" : `${value.toLocaleString("en-US")} RLUSD`;
}

function modeLabel(mode: PublicDeal["settlementMode"]): string {
  if (mode === "multisig") return "2-of-3 Multi-Sig Vault";
  if (mode === "token_escrow") return "Native Token Escrow (XLS-85)";
  return "XRP native escrow";
}

function ledgerLabel(label: string): string {
  const labels: Record<string, string> = {
    buyerTrustSet: "Buyer TrustSet",
    sellerTrustSet: "Seller TrustSet",
    rlusdTopUp: "RLUSD top-up",
    vaultFundXrp: "Vault XRP funding",
    arbitratorFundXrp: "Arbitrator XRP funding",
    vaultTrustSet: "Vault TrustSet",
    arbitratorTrustSet: "Arbitrator TrustSet",
    signerListSet: "SignerListSet",
    disableMaster: "DisableMaster",
    vaultPayment: "Vault funding Payment",
    escrowCreate: "EscrowCreate",
    release: "Release",
    cancel: "Cancel",
  };
  return labels[label] ?? label;
}
