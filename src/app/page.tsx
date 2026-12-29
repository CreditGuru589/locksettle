import Link from "next/link";
import { FeeCalculator } from "@/components/FeeCalculator";
import { TEMPLATES } from "@/lib/templates";

export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <div className="shell">
          <div className="eyebrow">RLUSD-first · XRPL Testnet · Non-custodial settlement</div>
          <h1>Dollar escrow that never takes custody.</h1>
          <p className="lede">
            LockSettle settles online sales in RLUSD, a dollar-pegged stablecoin. Zero crypto price
            volatility while funds sit in escrow. Delivery proof and buyer approval release the
            locked RLUSD in 3–5 seconds. XRP remains available as a secondary currency.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/start">
              Run a live RLUSD deal
            </Link>
            <Link className="btn btn-ghost" href="/architecture">
              See the settlement architecture
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell grid-3">
          <article className="card">
            <div className="kicker">Settlement currency</div>
            <div className="metric">RLUSD</div>
            <p className="small muted">
              Dollar-pegged stablecoin. Zero crypto price volatility while funds sit in escrow.
            </p>
          </article>
          <article className="card">
            <div className="kicker">LockSettle fee</div>
            <div className="metric">0.25%</div>
            <p className="small muted">$15 minimum, $250 cap, plus a network fee under $0.001.</p>
          </article>
          <article className="card">
            <div className="kicker">Custody</div>
            <div className="metric">None</div>
            <p className="small muted">
              RLUSD locks in XLS-85 Token Escrow, or in a 2-of-3 vault when Mainnet token locking is
              not yet enabled.
            </p>
          </article>
        </div>
      </section>

      <div className="shell">
        <FeeCalculator />

        <section className="section" id="templates">
          <h2>Four sale templates</h2>
          <p className="sub">
            Each template drafts the agreement, proof checklist, and dispute evidence. Amounts are
            shown in RLUSD.
          </p>
          <div className="grid-4">
            {TEMPLATES.map((template) => (
              <Link key={template.id} className="template-card" href={`/start?template=${template.id}`}>
                <div className="kicker">{template.short}</div>
                <h3>{template.name}</h3>
                <p>{template.detail}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>Two RLUSD settlement modes</h2>
          <p className="sub">
            Testnet uses protocol-level Token Escrow today. The 2-of-3 vault is the Mainnet-ready
            path while Ripple’s RLUSD issuer has AllowTrustLineLocking off.
          </p>
          <div className="grid-2">
            <article className="card">
              <div className="kicker">Default on Testnet</div>
              <h3>Native Token Escrow (XLS-85)</h3>
              <p className="small muted">
                EscrowCreate locks an issued RLUSD amount with a PREIMAGE-SHA-256 condition and
                CancelAfter. The issuer must enable AllowTrustLineLocking. This is the default
                Testnet path and is ready for Mainnet the moment Ripple enables that flag on the
                RLUSD issuer.
              </p>
            </article>
            <article className="card">
              <div className="kicker">Mainnet RLUSD today</div>
              <h3>2-of-3 Multi-Sig Vault</h3>
              <p className="small muted">
                A dedicated vault account holds the RLUSD. SignerListSet sets Buyer, Seller, and a
                neutral arbitrator at weight 1 with quorum 2, then the vault master key is disabled.
                Buyer and Seller release to the Seller. Buyer and arbitrator, or Seller and
                arbitrator, can refund or settle a dispute. No single party can move the funds.
              </p>
            </article>
          </div>
        </section>

        <section className="section">
          <h2>How a deal settles</h2>
          <p className="sub">A reviewer can complete this path on XRPL Testnet with live RLUSD.</p>
          <div className="card steps">
            <div className="step">
              <div className="step-num">1</div>
              <div>
                <strong>Draft the terms</strong>
                <p className="small muted">
                  Choose a template, describe the sale, and generate the agreement and proof
                  checklist. No API key is required.
                </p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">2</div>
              <div>
                <strong>Fund Testnet demo wallets</strong>
                <p className="small muted">
                  One click funds Buyer and Seller with Testnet XRP, opens RLUSD trust lines, and
                  mints demo RLUSD to the Buyer.
                </p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">3</div>
              <div>
                <strong>Lock RLUSD</strong>
                <p className="small muted">
                  Token Escrow locks the RLUSD IOU on-ledger. The 2-of-3 vault receives the Buyer’s
                  RLUSD after SignerListSet and DisableMaster.
                </p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">4</div>
              <div>
                <strong>Prove delivery, then release</strong>
                <p className="small muted">
                  The seller submits proof. The buyer approves. EscrowFinish or a 2-of-3 Payment
                  settles RLUSD to the seller, and the deal link keeps working after refresh.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
