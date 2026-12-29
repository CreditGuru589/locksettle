"use client";

import { useMemo, useState } from "react";
import {
  DEFAULT_SALE_USD,
  MAX_SALE_USD,
  MIN_SALE_USD,
  formatPct,
  formatUsd,
  quoteFees,
} from "@/lib/fees";

export function FeeCalculator() {
  const [amount, setAmount] = useState(DEFAULT_SALE_USD);
  const quote = useMemo(() => quoteFees(amount), [amount]);

  return (
    <section className="section" id="calculator">
      <h2>Live fee-savings calculator</h2>
      <p className="sub">
        Compare a standard Escrow.com tiered estimate with LockSettle for any RLUSD sale from{" "}
        {formatUsd(MIN_SALE_USD)} RLUSD to {formatUsd(MAX_SALE_USD)} RLUSD. RLUSD is dollar-pegged,
        so the locked amount has zero crypto price volatility while funds sit in escrow.
      </p>
      <div className="card stack">
        <div className="row-between">
          <label className="field" htmlFor="sale-amount" style={{ flex: 1 }}>
            Sale amount (RLUSD)
            <input
              id="sale-amount"
              type="number"
              min={MIN_SALE_USD}
              max={MAX_SALE_USD}
              step={100}
              value={amount}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
          </label>
          <div style={{ textAlign: "right" }}>
            <div className="kicker">You save</div>
            <div className="metric" style={{ color: "var(--emerald-dark)" }}>
              {formatUsd(quote.savingsUsd)}
            </div>
          </div>
        </div>
        <input
          className="range"
          type="range"
          min={MIN_SALE_USD}
          max={MAX_SALE_USD}
          step={100}
          value={quote.amountUsd}
          onChange={(event) => setAmount(Number(event.target.value))}
          aria-label="Sale amount slider"
        />
        <div className="grid-2">
          <div className="stack">
            <div className="kicker">Escrow.com</div>
            <div className="metric">{formatUsd(quote.escrowComFeeUsd)}</div>
            <p className="small muted">
              Standard tiered estimate, {formatPct(quote.escrowComRate)} effective. {quote.escrowComTierLabel}.
              Published USD schedule, labeled as an estimate.
            </p>
          </div>
          <div className="stack">
            <div className="kicker">LockSettle · RLUSD</div>
            <div className="metric">{formatUsd(quote.lockSettleFeeUsd)}</div>
            <p className="small muted">
              Settles {formatUsd(quote.amountUsd)} RLUSD. 0.25% fee, {formatUsd(15)} minimum,{" "}
              {formatUsd(250)} cap, plus an XRPL network fee of {quote.networkFeeLabel}. Effective
              rate {formatPct(quote.lockSettleRate)}.
            </p>
          </div>
        </div>
        <p className="small muted">
          Escrow.com figures are a standard tiered estimate from the published USD fee schedule, not a
          live quote from Escrow.com. LockSettle savings equal that estimate minus the LockSettle fee.
        </p>
      </div>
    </section>
  );
}
