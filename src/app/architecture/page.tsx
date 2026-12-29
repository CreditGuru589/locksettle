export default function ArchitecturePage() {
  return (
    <main className="shell" style={{ paddingTop: 36 }}>
      <div className="eyebrow">Architecture and XRPL roadmap</div>
      <h1 style={{ marginTop: 14, fontSize: "clamp(32px, 5vw, 52px)" }}>
        RLUSD settlement without a custodian.
      </h1>
      <p className="lede">
        LockSettle is RLUSD-first. Buyers and sellers transact in a dollar-pegged stablecoin, so the
        sale amount has zero crypto price volatility while funds sit in escrow. XRP remains a
        secondary currency toggle.
      </p>

      <section className="section">
        <h2>System flow</h2>
        <div className="diagram" style={{ marginTop: 16 }}>
          <div className="diagram-step">
            <div className="kicker">Buyer</div>
            <strong>Locks RLUSD from the buyer account</strong>
            <p className="small muted">
              Token Escrow uses EscrowCreate with an RLUSD IOU amount, a PREIMAGE-SHA-256 Condition,
              and CancelAfter. The vault path pays RLUSD into a 2-of-3 account.
            </p>
          </div>
          <div className="diagram-arrow">↓</div>
          <div className="diagram-step">
            <div className="kicker">XRP Ledger</div>
            <strong>Non-custodial lock</strong>
            <p className="small muted">
              The ledger holds the RLUSD. LockSettle stores the deal record and the public
              condition, not the proceeds.
            </p>
          </div>
          <div className="diagram-arrow">↓</div>
          <div className="diagram-step">
            <div className="kicker">Delivery</div>
            <strong>Seller proof and checklist</strong>
            <p className="small muted">
              The drafting engine writes the agreement, checklist, and dispute evidence requirements
              for the selected template.
            </p>
          </div>
          <div className="diagram-arrow">↓</div>
          <div className="diagram-step">
            <div className="kicker">Buyer approval</div>
            <strong>EscrowFinish or a 2-of-3 Payment</strong>
            <p className="small muted">
              Approval releases RLUSD to the seller in 3–5 seconds. The fulfillment stays withheld
              until settlement on the Token Escrow path.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>RLUSD settlement modes</h2>
        <div className="grid-2">
          <article className="card">
            <div className="kicker">Default on Testnet</div>
            <h3>XLS-85 Token Escrow</h3>
            <p className="small muted">
              TokenEscrow is live on XRPL Testnet and Mainnet. EscrowCreate can lock an issued
              currency when the issuer has AllowTrustLineLocking enabled (AccountSet SetFlag 17).
              LockSettle provisions a Testnet RLUSD issuer with DefaultRipple and
              AllowTrustLineLocking, opens Buyer and Seller trust lines for currency
              524C555344000000000000000000000000000000, and runs real EscrowCreate, EscrowFinish, and
              EscrowCancel against that IOU. This mode is ready for Mainnet RLUSD as soon as Ripple
              enables AllowTrustLineLocking on issuer rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De.
            </p>
          </article>
          <article className="card">
            <div className="kicker">Mainnet RLUSD today</div>
            <h3>2-of-3 Multi-Sig Vault</h3>
            <p className="small muted">
              Ripple’s Mainnet RLUSD issuer currently has lsfAllowTrustLineLocking false, so native
              Token Escrow cannot lock Mainnet RLUSD yet. The vault path works with live Mainnet
              RLUSD today and is fully non-custodial. LockSettle creates a dedicated vault, sets its
              RLUSD trust line, submits SignerListSet with quorum 2 (Buyer, Seller, and a neutral
              arbitrator, weight 1 each), disables the vault master key, and funds the vault with
              the Buyer’s RLUSD. Release is a real 2-of-3 Payment: Buyer and Seller pay the Seller.
              Buyer and arbitrator, or Seller and arbitrator, handle refund or dispute settlement.
            </p>
          </article>
        </div>
      </section>

      <section className="section">
        <h2>Signing model</h2>
        <div className="grid-2">
          <article className="card">
            <h3>Testnet sandbox</h3>
            <p className="small muted">
              “Fund Testnet Demo Wallets” creates real Buyer and Seller accounts through the official
              faucet, opens RLUSD trust lines, and mints demo Testnet RLUSD. The sandbox keeps those
              Testnet seeds on the server so a reviewer can submit Token Escrow and 2-of-3 vault
              transactions without installing a wallet. Seeds are never shown in the deal page. Demo
              Testnet RLUSD is issued by LockSettle’s Testnet issuer, not by Ripple’s Mainnet issuer.
            </p>
          </article>
          <article className="card">
            <h3>Mainnet wallets</h3>
            <p className="small muted">
              Production signing uses the party’s own wallet, including passkey wallets and Xaman.
              LockSettle prepares the unsigned transaction. The buyer, seller, or arbitrator signs
              it. The platform does not receive Mainnet seeds and does not custody the locked RLUSD.
            </p>
          </article>
        </div>
      </section>

      <section className="section">
        <h2>Dispute guardrail</h2>
        <article className="card">
          <p className="small muted">
            A dispute is a 2-of-3 review among buyer, seller, and a neutral arbiter. LockSettle’s
            drafting engine assembles the evidence package: agreement, proof, checklist, and the
            evidence the template requires. While a dispute is open, Approve & Release is blocked.
            On the vault path, a disputed refund or release needs both the buyer approval key and
            the seller approval key. One party cannot move disputed funds alone. The engine never
            releases disputed funds on its own. After CancelAfter, Token Escrow can return RLUSD
            with EscrowCancel, and the vault can refund to the buyer.
          </p>
        </article>
      </section>

      <section className="section">
        <h2>XRPL alignment</h2>
        <div className="grid-2">
          <article className="card">
            <div className="kicker">Default</div>
            <h3>RLUSD Token Escrow</h3>
            <p className="small muted">
              XLS-85 extends the native escrow object to issued assets. This demo locks Testnet
              RLUSD with a real condition, OfferSequence, and explorer links.
            </p>
          </article>
          <article className="card">
            <div className="kicker">Mainnet-ready</div>
            <h3>2-of-3 RLUSD vault</h3>
            <p className="small muted">
              SignerListSet, DisableMaster, and multi-signed Payment work with Mainnet RLUSD today,
              without waiting for the issuer to enable trust-line locking.
            </p>
          </article>
          <article className="card">
            <div className="kicker">Secondary</div>
            <h3>XRP native escrow</h3>
            <p className="small muted">
              EscrowCreate, EscrowFinish, and EscrowCancel for XRP remain available as a currency
              toggle. RLUSD is selected by default.
            </p>
          </article>
          <article className="card">
            <div className="kicker">Onboarding</div>
            <h3>Sponsor amendment</h3>
            <p className="small muted">
              The XRPL Sponsor amendment lets an application sponsor account reserves and fees, so a
              buyer can open a first escrow without learning reserve math.
            </p>
          </article>
          <article className="card">
            <div className="kicker">Phase 2</div>
            <h3>Licensed fiat-to-RLUSD rails</h3>
            <p className="small muted">
              A later phase adds licensed bank rails that convert fiat to RLUSD before the escrow is
              locked. That conversion stays with a licensed partner. The escrow itself remains
              non-custodial on the ledger.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
