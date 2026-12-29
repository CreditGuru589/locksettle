import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell header-row">
        <Link className="brand" href="/">
          <span className="brand-mark">L</span>
          LockSettle
        </Link>
        <nav className="nav">
          <Link className="hide-sm" href="/#calculator">
            Fee savings
          </Link>
          <Link href="/architecture">
            Architecture
          </Link>
          <Link className="btn btn-primary" href="/start">
            Start a deal
          </Link>
        </nav>
      </div>
    </header>
  );
}
