export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="shell">
        <strong>LockSettle</strong> · locksettle.com
        <br />
        Testnet demonstration for online escrow settled in RLUSD on the XRP Ledger, with XRP as a
        secondary currency. Testnet XRP and demo RLUSD have no monetary value. This sandbox signs
        with server-held Testnet keys so a reviewer can finish a deal without installing a wallet.
        Mainnet signing stays in the buyer and seller wallets. LockSettle does not take custody of
        sale proceeds. Not legal, tax, or investment advice.
      </div>
    </footer>
  );
}
